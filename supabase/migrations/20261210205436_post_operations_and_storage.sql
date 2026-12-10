create role daycare_post_executor nologin noinherit;
grant daycare_post_executor to postgres;
grant usage, create on schema private to daycare_post_executor;
grant usage on schema public, auth, storage to daycare_post_executor;
grant usage on type public.post_type, public.post_recipient_mode to daycare_post_executor;
grant select, update(id) on public.users, public.rooms, public.children to daycare_post_executor;
grant select, insert, update(id) on public.posts to daycare_post_executor;
grant select, insert on public.post_children, public.post_photos to daycare_post_executor;
grant select on storage.objects to daycare_post_executor;

create policy post_executor_users on public.users to daycare_post_executor using (true) with check (true);
create policy post_executor_rooms on public.rooms to daycare_post_executor using (true) with check (true);
create policy post_executor_children on public.children to daycare_post_executor using (true) with check (true);
create policy post_executor_posts on public.posts to daycare_post_executor using (true) with check (true);
create policy post_executor_recipients on public.post_children to daycare_post_executor using (true) with check (true);
create policy post_executor_photos on public.post_photos to daycare_post_executor using (true) with check (true);
create policy post_executor_storage on storage.objects for select to daycare_post_executor using (bucket_id = 'post-photos');

create table private.post_storage_settings (
  singleton boolean primary key default true check (singleton),
  key_hash bytea not null check (octet_length(key_hash) = 32)
);
create table private.post_operations (
  id uuid primary key,
  actor_id uuid not null references public.users(id) on delete restrict,
  daycare_id uuid not null references public.daycares(id) on delete restrict,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'published', 'abandoned')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default (clock_timestamp() + interval '24 hours')
);
create index post_operations_actor_idx on private.post_operations(actor_id, created_at);
create index post_operations_expiry_idx on private.post_operations(expires_at) where status = 'pending';
create table private.post_uploads (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null references private.post_operations(id) on delete restrict,
  position integer not null check (position between 0 and 4),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  source_hash text not null check (source_hash ~ '^[a-f0-9]{64}$'),
  storage_path text not null unique,
  size_bytes integer check (size_bytes between 1 and 5000000),
  verified boolean not null default false,
  unique (operation_id, position)
);
alter table private.post_storage_settings enable row level security;
alter table private.post_operations enable row level security;
alter table private.post_uploads enable row level security;
revoke all on private.post_storage_settings, private.post_operations, private.post_uploads from public, anon, authenticated, service_role;
grant select, insert, update on private.post_storage_settings, private.post_operations, private.post_uploads to daycare_post_executor;
create policy post_executor_settings on private.post_storage_settings to daycare_post_executor using (true) with check (true);
create policy post_executor_operations on private.post_operations to daycare_post_executor using (true) with check (true);
create policy post_executor_uploads on private.post_uploads to daycare_post_executor using (true) with check (true);

create function private.post_storage_key_valid() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.post_storage_settings
    where key_hash = sha256(convert_to(coalesce(
      nullif(current_setting('request.headers', true), '')::jsonb->>'x-post-storage-key', ''
    ), 'UTF8'))
  );
$$;
alter function private.post_storage_key_valid() owner to daycare_post_executor;
revoke all on function private.post_storage_key_valid() from public, anon, authenticated, service_role;

create function private.post_photos_allowed(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.post_children where post_id = p_post)
    and not exists (
      select 1 from public.post_children pc
      join public.children c on c.id = pc.child_id join public.rooms r on r.id = c.room_id
      join public.posts p on p.id = pc.post_id
      where pc.post_id = p_post and (not c.photo_consent or r.daycare_id <> p.daycare_id)
    );
$$;
alter function private.post_photos_allowed(uuid) owner to daycare_post_executor;
revoke all on function private.post_photos_allowed(uuid) from public, anon, authenticated, service_role;

create function private.post_storage_access(p_bucket text, p_path text, p_action text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_bucket = 'post-photos' and private.post_storage_key_valid() and exists (
    select 1 from private.post_uploads upload
    join private.post_operations operation on operation.id = upload.operation_id
    join public.users actor on actor.id = auth.uid()
    where upload.storage_path = p_path and actor.status = 'active' and actor.role in ('staff', 'admin')
      and actor.daycare_id = operation.daycare_id and (
        (p_action = 'insert' and operation.actor_id = actor.id and operation.status = 'pending'
          and operation.expires_at > clock_timestamp() and not upload.verified)
        or (p_action = 'delete' and operation.actor_id = actor.id and operation.status = 'abandoned')
        or (p_action = 'select' and (
          (operation.status = 'published' and upload.verified and private.post_photos_allowed(operation.id))
          or (operation.status = 'abandoned' and operation.actor_id = actor.id)
        ))
      )
  );
$$;
alter function private.post_storage_access(text, text, text) owner to daycare_post_executor;
revoke all on function private.post_storage_access(text, text, text) from public, anon, authenticated, service_role;
grant execute on function private.post_storage_access(text, text, text) to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', false, 5000000, array['image/jpeg', 'image/png', 'image/webp']);
create policy post_photo_insert on storage.objects for insert to authenticated
  with check (private.post_storage_access(bucket_id, name, 'insert'));
create policy post_photo_read on storage.objects for select to authenticated
  using (private.post_storage_access(bucket_id, name, 'select'));
create policy post_photo_cleanup on storage.objects for delete to authenticated
  using (private.post_storage_access(bucket_id, name, 'delete'));

-- Serializa los cambios de integrantes con la captura de una sala completa.
create function private.lock_post_recipient_room() returns trigger
language plpgsql security definer set search_path = '' as $$
declare room_ids uuid[];
begin
  if tg_op = 'INSERT' then room_ids := array[new.room_id];
  elsif tg_op = 'DELETE' then room_ids := array[old.room_id];
  else room_ids := array[old.room_id, new.room_id]; end if;
  perform id from public.rooms where id = any(room_ids) order by id for share;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
alter function private.lock_post_recipient_room() owner to daycare_post_executor;
revoke all on function private.lock_post_recipient_room() from public, anon, authenticated, service_role;
create trigger lock_post_recipient_room before insert or update or delete on public.children
  for each row execute function private.lock_post_recipient_room();

create function private.post_command(p_command text, p_id uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor public.users%rowtype;
  operation private.post_operations%rowtype;
  upload private.post_uploads%rowtype;
  room_value uuid;
  recipients uuid[];
  requested uuid[];
  photos jsonb;
  descriptor jsonb;
  position_value integer := 0;
  path_value text;
  size_value integer;
begin
  select * into actor from public.users where id = auth.uid() for share;
  if actor.id is null or actor.status <> 'active' or actor.role not in ('staff', 'admin') then
    return jsonb_build_object('ok', false, 'code', 'forbidden');
  end if;
  if p_command = 'cleanup' then
    update private.post_operations set status = 'abandoned'
      where actor_id = actor.id and status = 'pending' and expires_at <= clock_timestamp();
    return jsonb_build_object('ok', true, 'paths', coalesce((
      select jsonb_agg(u.storage_path) from private.post_uploads u
      join private.post_operations o on o.id = u.operation_id
      where o.actor_id = actor.id and o.status = 'abandoned'
    ), '[]'::jsonb));
  end if;
  if p_id is null then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 13));
  select * into operation from private.post_operations where id = p_id for update;
  if found and (operation.actor_id <> actor.id or operation.daycare_id <> actor.daycare_id) then
    return jsonb_build_object('ok', false, 'code', 'forbidden');
  end if;

  if p_command = 'prepare' then
    if operation.id is not null then
      if operation.payload <> p_payload then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
      if operation.status <> 'pending' then
        return jsonb_build_object('ok', operation.status = 'published', 'published', operation.status = 'published', 'id', p_id, 'code', 'closed');
      end if;
    else
      if jsonb_typeof(p_payload) <> 'object' or jsonb_typeof(p_payload->'text') is distinct from 'string'
        or char_length(p_payload->>'text') not between 1 and 3000
        or p_payload->>'text' is distinct from btrim(p_payload->>'text', U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
        or coalesce(p_payload->>'type', '') not in ('food','nap','activity','achievement','mood','photo','announcement')
        or coalesce(p_payload->>'mode', '') not in ('children', 'room')
        or jsonb_typeof(p_payload->'photos') is distinct from 'array'
        or jsonb_array_length(p_payload->'photos') > 5 then
        return jsonb_build_object('ok', false, 'code', 'invalid');
      end if;
      photos := p_payload->'photos';
      if jsonb_array_length(photos) > 0 and not private.post_storage_key_valid() then
        return jsonb_build_object('ok', false, 'code', 'configuration');
      end if;
      if p_payload->>'mode' = 'room' then
        room_value := (p_payload->>'roomId')::uuid;
        if not exists (select 1 from public.rooms where id = room_value and daycare_id = actor.daycare_id) then
          return jsonb_build_object('ok', false, 'code', 'recipients');
        end if;
        select array_agg(id) into recipients from public.children where room_id = room_value and status = 'active';
      else
        if jsonb_typeof(p_payload->'childIds') is distinct from 'array' then
          return jsonb_build_object('ok', false, 'code', 'recipients');
        end if;
        select array_agg(distinct value::uuid) into requested from jsonb_array_elements_text(p_payload->'childIds');
        select array_agg(c.id) into recipients from public.children c join public.rooms r on r.id = c.room_id
          where c.id = any(requested) and c.status = 'active' and r.daycare_id = actor.daycare_id;
        if coalesce(cardinality(requested), 0) <> coalesce(cardinality(recipients), 0) then
          return jsonb_build_object('ok', false, 'code', 'recipients');
        end if;
      end if;
      if coalesce(cardinality(recipients), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'recipients'); end if;
      if jsonb_array_length(photos) > 0 and exists (select 1 from public.children where id = any(recipients) and not photo_consent) then
        return jsonb_build_object('ok', false, 'code', 'consent');
      end if;
      insert into private.post_operations(id, actor_id, daycare_id, payload) values (p_id, actor.id, actor.daycare_id, p_payload);
      for descriptor in select value from jsonb_array_elements(photos) loop
        if coalesce(descriptor->>'mimeType', '') not in ('image/jpeg', 'image/png', 'image/webp')
          or coalesce(descriptor->>'sourceHash', '') !~ '^[a-f0-9]{64}$' then
          raise exception using errcode = '22023', message = 'Invalid photo descriptor';
        end if;
        path_value := actor.daycare_id || '/' || p_id || '/' || gen_random_uuid() || '.' ||
          case descriptor->>'mimeType' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end;
        insert into private.post_uploads(operation_id, position, mime_type, source_hash, storage_path)
          values (p_id, position_value, descriptor->>'mimeType', descriptor->>'sourceHash', path_value);
        position_value := position_value + 1;
      end loop;
    end if;
    return jsonb_build_object('ok', true, 'id', p_id, 'uploads', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'position', position) order by position)
      from private.post_uploads where operation_id = p_id
    ), '[]'::jsonb));
  end if;

  if operation.id is null then
    if p_command = 'abort' then return jsonb_build_object('ok', true, 'abandoned', true); end if;
    return jsonb_build_object('ok', false, 'code', 'invalid');
  end if;
  if operation.status = 'published' then return jsonb_build_object('ok', true, 'published', true, 'id', p_id); end if;
  if p_command = 'abort' then
    update private.post_operations set status = 'abandoned' where id = p_id;
    return jsonb_build_object('ok', true, 'abandoned', true);
  end if;
  if operation.status <> 'pending' or operation.expires_at <= clock_timestamp() then
    return jsonb_build_object('ok', false, 'code', 'closed');
  end if;
  if p_command in ('upload', 'verify') then
    if not private.post_storage_key_valid() then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
    select * into upload from private.post_uploads where id = (p_payload->>'uploadId')::uuid and operation_id = p_id for update;
    if upload.id is null then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
    if p_command = 'verify' then
      size_value := (p_payload->>'size')::integer;
      if size_value not between 1 and 5000000 or not exists (
        select 1 from storage.objects where bucket_id = 'post-photos' and name = upload.storage_path
          and (metadata->>'size')::bigint = size_value and metadata->>'mimetype' = upload.mime_type
      ) then return jsonb_build_object('ok', false, 'code', 'upload'); end if;
      update private.post_uploads set verified = true, size_bytes = size_value where id = upload.id;
      return jsonb_build_object('ok', true);
    end if;
    return jsonb_build_object('ok', true, 'path', upload.storage_path, 'mimeType', upload.mime_type,
      'sourceHash', upload.source_hash, 'verified', upload.verified);
  end if;
  if p_command <> 'publish' then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;

  if operation.payload->>'mode' = 'room' then
    room_value := (operation.payload->>'roomId')::uuid;
    perform id from public.rooms where id = room_value and daycare_id = actor.daycare_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'recipients'); end if;
    perform id from public.children where room_id = room_value order by id for share;
    select array_agg(id) into recipients from public.children where room_id = room_value and status = 'active';
  else
    select array_agg(distinct value::uuid) into requested from jsonb_array_elements_text(operation.payload->'childIds');
    perform c.id from public.children c join public.rooms r on r.id = c.room_id
      where c.id = any(requested) and r.daycare_id = actor.daycare_id order by c.id for share of c, r;
    select array_agg(c.id) into recipients from public.children c join public.rooms r on r.id = c.room_id
      where c.id = any(requested) and c.status = 'active' and r.daycare_id = actor.daycare_id;
    if coalesce(cardinality(requested), 0) <> coalesce(cardinality(recipients), 0) then
      return jsonb_build_object('ok', false, 'code', 'recipients');
    end if;
  end if;
  if coalesce(cardinality(recipients), 0) = 0 then return jsonb_build_object('ok', false, 'code', 'recipients'); end if;
  if exists (select 1 from private.post_uploads where operation_id = p_id) then
    if exists (select 1 from public.children where id = any(recipients) and not photo_consent) then
      return jsonb_build_object('ok', false, 'code', 'consent');
    end if;
    if exists (
      select 1 from private.post_uploads u where u.operation_id = p_id and (not u.verified or not exists (
        select 1 from storage.objects o where o.bucket_id = 'post-photos' and o.name = u.storage_path
          and (o.metadata->>'size')::bigint = u.size_bytes and o.metadata->>'mimetype' = u.mime_type
      ))
    ) then return jsonb_build_object('ok', false, 'code', 'upload'); end if;
  end if;
  set constraints public.posts_require_recipients, public.post_children_integrity, public.post_photos_integrity deferred;
  insert into public.posts(id, daycare_id, author_id, type, text, recipient_mode, room_id)
    values (p_id, actor.daycare_id, actor.id, (operation.payload->>'type')::public.post_type,
      operation.payload->>'text', (operation.payload->>'mode')::public.post_recipient_mode, room_value);
  insert into public.post_children(post_id, child_id) select p_id, unnest(recipients);
  insert into public.post_photos(id, post_id, storage_path, position, mime_type, size_bytes)
    select id, p_id, storage_path, position, mime_type, size_bytes from private.post_uploads where operation_id = p_id;
  set constraints public.posts_require_recipients, public.post_children_integrity, public.post_photos_integrity immediate;
  update private.post_operations set status = 'published' where id = p_id;
  return jsonb_build_object('ok', true, 'published', true, 'id', p_id);
exception when invalid_text_representation or invalid_parameter_value or numeric_value_out_of_range then
  return jsonb_build_object('ok', false, 'code', 'invalid');
end;
$$;
alter function private.post_command(text, uuid, jsonb) owner to daycare_post_executor;
revoke all on function private.post_command(text, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function private.post_command(text, uuid, jsonb) to authenticated;
create function public.post_command(p_command text, p_id uuid, p_payload jsonb default '{}') returns jsonb
language sql security invoker set search_path = '' as $$ select private.post_command(p_command, p_id, p_payload); $$;
revoke all on function public.post_command(text, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.post_command(text, uuid, jsonb) to authenticated;

create function private.post_feed(p_before timestamptz, p_before_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare daycare uuid; items jsonb; last_item jsonb; has_more boolean;
begin
  select daycare_id into daycare from public.users where id = auth.uid() and status = 'active' and role in ('staff', 'admin');
  if daycare is null then raise exception using errcode = '42501', message = 'Post feed access denied'; end if;
  if (p_before is null) <> (p_before_id is null) or (p_before is not null and not isfinite(p_before)) then
    raise exception using errcode = '22023', message = 'Invalid feed cursor';
  end if;
  select coalesce(jsonb_agg(item order by created_at desc, id desc), '[]'::jsonb) into items from (
    select p.id, p.created_at, jsonb_build_object(
      'id', p.id, 'type', p.type, 'text', p.text, 'createdAt', p.created_at,
      'authorName', u.full_name, 'mode', p.recipient_mode,
      'recipients', (select jsonb_agg(case when r.daycare_id = daycare then c.full_name else 'Destinatario no disponible' end order by c.full_name, c.id)
        from public.post_children pc join public.children c on c.id = pc.child_id join public.rooms r on r.id = c.room_id where pc.post_id = p.id),
      'photos', case when private.post_photos_allowed(p.id) then coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'position', position) order by position) from public.post_photos where post_id = p.id
      ), '[]'::jsonb) else '[]'::jsonb end,
      'photosHidden', exists (select 1 from public.post_photos where post_id = p.id) and not private.post_photos_allowed(p.id)
    ) as item from public.posts p join public.users u on u.id = p.author_id
    where p.daycare_id = daycare and (p_before is null or (p.created_at, p.id) < (p_before, p_before_id))
    order by p.created_at desc, p.id desc limit 21
  ) page;
  has_more := jsonb_array_length(items) > 20;
  if has_more then items := items - 20; end if;
  last_item := items->-1;
  return jsonb_build_object('items', items, 'nextCursor', case when has_more then
    jsonb_build_object('createdAt', last_item->>'createdAt', 'id', last_item->>'id') else null end);
end;
$$;
alter function private.post_feed(timestamptz, uuid) owner to daycare_post_executor;
revoke all on function private.post_feed(timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function private.post_feed(timestamptz, uuid) to authenticated;
create function public.post_feed(p_before timestamptz default null, p_before_id uuid default null) returns jsonb
language sql security invoker set search_path = '' as $$ select private.post_feed(p_before, p_before_id); $$;
revoke all on function public.post_feed(timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function public.post_feed(timestamptz, uuid) to authenticated;

create function private.configure_post_storage_key(p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid key hash'; end if;
  if exists (select 1 from private.post_operations where status = 'pending' and expires_at > clock_timestamp()) then
    raise exception 'Cannot rotate storage key while uploads are pending';
  end if;
  insert into private.post_storage_settings(singleton, key_hash) values (true, decode(p_hash, 'hex'))
    on conflict (singleton) do update set key_hash = excluded.key_hash;
end;
$$;
alter function private.configure_post_storage_key(text) owner to daycare_post_executor;
revoke all on function private.configure_post_storage_key(text) from public, anon, authenticated, service_role;
grant execute on function private.configure_post_storage_key(text) to service_role;
create function public.configure_post_storage_key(p_hash text) returns void
language sql security invoker set search_path = '' as $$ select private.configure_post_storage_key(p_hash); $$;
revoke all on function public.configure_post_storage_key(text) from public, anon, authenticated, service_role;
grant execute on function public.configure_post_storage_key(text) to service_role;

create function private.post_cleanup_candidates() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update private.post_operations set status = 'abandoned' where status = 'pending' and expires_at <= clock_timestamp();
  return coalesce((select jsonb_agg(u.storage_path) from private.post_uploads u
    join private.post_operations o on o.id = u.operation_id where o.status = 'abandoned'), '[]'::jsonb);
end;
$$;
alter function private.post_cleanup_candidates() owner to daycare_post_executor;
revoke all on function private.post_cleanup_candidates() from public, anon, authenticated, service_role;
grant execute on function private.post_cleanup_candidates() to service_role;
create function public.post_cleanup_candidates() returns jsonb language sql security invoker set search_path = ''
  as $$ select private.post_cleanup_candidates(); $$;
revoke all on function public.post_cleanup_candidates() from public, anon, authenticated, service_role;
grant execute on function public.post_cleanup_candidates() to service_role;
revoke create on schema private from daycare_post_executor;
