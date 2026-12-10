create type public.post_type as enum (
  'food', 'nap', 'activity', 'achievement', 'mood', 'photo', 'announcement'
);
create type public.post_recipient_mode as enum ('children', 'room');

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  daycare_id uuid not null references public.daycares(id) on delete restrict,
  author_id uuid not null references public.users(id) on delete restrict,
  type public.post_type not null,
  text text not null constraint posts_text_valid check (
    char_length(text) between 1 and 3000
    and text = btrim(text, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
  ),
  recipient_mode public.post_recipient_mode not null,
  room_id uuid references public.rooms(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  constraint posts_recipient_mode_valid check ((recipient_mode = 'room') = (room_id is not null))
);
create index posts_feed_idx on public.posts(daycare_id, created_at desc, id desc);
create index posts_author_idx on public.posts(author_id);
create index posts_room_idx on public.posts(room_id) where room_id is not null;

create table public.post_children (
  post_id uuid not null references public.posts(id) on delete restrict,
  child_id uuid not null references public.children(id) on delete restrict,
  primary key (post_id, child_id)
);
create index post_children_child_idx on public.post_children(child_id);

create table public.post_photos (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete restrict,
  storage_path text not null unique constraint post_photos_path_valid check (
    char_length(storage_path) between 1 and 240
    and storage_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp)$'
  ),
  position integer not null constraint post_photos_position_valid check (position between 0 and 4),
  mime_type text not null constraint post_photos_mime_valid check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null constraint post_photos_size_valid check (size_bytes between 1 and 5000000),
  created_at timestamptz not null default clock_timestamp(),
  constraint post_photos_extension_valid check (
    (mime_type = 'image/jpeg' and right(storage_path, 4) = '.jpg')
    or (mime_type = 'image/png' and right(storage_path, 4) = '.png')
    or (mime_type = 'image/webp' and right(storage_path, 5) = '.webp')
  ),
  unique (post_id, position)
);

alter table public.posts enable row level security;
alter table public.post_children enable row level security;
alter table public.post_photos enable row level security;
revoke all on public.posts, public.post_children, public.post_photos from public, anon, authenticated, service_role;
grant select on public.posts, public.post_children, public.post_photos to authenticated;

create policy staff_read_own_posts on public.posts for select to authenticated using (
  daycare_id = (
    select u.daycare_id from public.users u
    where u.id = (select auth.uid()) and u.status = 'active' and u.role in ('staff', 'admin')
  )
);
create policy staff_read_own_post_children on public.post_children for select to authenticated using (
  post_id in (select p.id from public.posts p)
);
create policy staff_read_consented_post_photos on public.post_photos for select to authenticated using (
  post_id in (select p.id from public.posts p)
  and exists (select 1 from public.post_children pc where pc.post_id = post_photos.post_id)
  and not exists (
    select 1 from public.post_children pc
    left join public.children c on c.id = pc.child_id
    where pc.post_id = post_photos.post_id and (c.id is null or not c.photo_consent)
  )
);

create function private.validate_post_author()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  author public.users%rowtype;
begin
  select * into author from public.users where id = new.author_id for share;
  if new.author_id is distinct from auth.uid() or author.id is null
    or author.status <> 'active' or author.role not in ('staff', 'admin')
    or author.daycare_id <> new.daycare_id then
    raise exception using errcode = '42501', message = 'Invalid post author';
  end if;
  if new.room_id is not null then
    perform 1 from public.rooms where id = new.room_id and daycare_id = new.daycare_id for share;
    if not found then
      raise exception using errcode = '23514', message = 'Invalid post room';
    end if;
  end if;
  new.created_at := clock_timestamp();
  return new;
end;
$$;

create function private.validate_post_child()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  publication public.posts%rowtype;
  recipient public.children%rowtype;
  recipient_daycare uuid;
begin
  if tg_op = 'UPDATE' and (old.post_id <> new.post_id or old.child_id <> new.child_id) then
    raise exception using errcode = '23514', message = 'Post recipients cannot be reassigned';
  end if;
  select * into publication from public.posts where id = new.post_id for update;
  select * into recipient from public.children where id = new.child_id for share;
  select daycare_id into recipient_daycare from public.rooms where id = recipient.room_id for share;
  if publication.id is null or recipient.id is null or recipient.status <> 'active'
    or recipient_daycare is distinct from publication.daycare_id
    or (publication.recipient_mode = 'room' and recipient.room_id <> publication.room_id) then
    raise exception using errcode = '23514', message = 'Invalid post recipient';
  end if;
  return new;
end;
$$;

-- La publicación y sus vínculos deben confirmarse juntos, no en escrituras independientes.
create function private.validate_post_integrity()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  publication_id uuid;
  publication public.posts%rowtype;
begin
  if tg_table_name = 'posts' then
    publication_id := new.id;
  elsif tg_op = 'DELETE' then
    publication_id := old.post_id;
  else
    publication_id := new.post_id;
  end if;
  select * into publication from public.posts where id = publication_id for update;
  if not found then return null; end if;

  if not exists (select 1 from public.post_children where post_id = publication_id) then
    raise exception using errcode = '23514', message = 'Post requires recipients';
  end if;
  if exists (
    select 1 from public.post_children pc
    join public.children c on c.id = pc.child_id
    join public.rooms r on r.id = c.room_id
    where pc.post_id = publication_id and (
      c.status <> 'active' or r.daycare_id <> publication.daycare_id
      or (publication.recipient_mode = 'room' and c.room_id <> publication.room_id)
    )
  ) then
    raise exception using errcode = '23514', message = 'Post recipients changed before confirmation';
  end if;
  if publication.recipient_mode = 'room' and exists (
    select 1 from public.children c
    where c.room_id = publication.room_id and c.status = 'active'
      and not exists (select 1 from public.post_children pc where pc.post_id = publication_id and pc.child_id = c.id)
  ) then
    raise exception using errcode = '23514', message = 'Incomplete post room snapshot';
  end if;
  if exists (
    select 1 from public.post_photos
    where post_id = publication_id and (
      split_part(storage_path, '/', 1) <> publication.daycare_id::text
      or split_part(storage_path, '/', 2) <> publication.id::text
    )
  ) then
    raise exception using errcode = '23514', message = 'Photo path does not match post';
  end if;
  if exists (select 1 from public.post_photos where post_id = publication_id) and exists (
    select 1 from public.post_children pc join public.children c on c.id = pc.child_id
    where pc.post_id = publication_id and not c.photo_consent
  ) then
    raise exception using errcode = '23514', message = 'Post photos require recipient consent';
  end if;
  return null;
end;
$$;

revoke all on function private.validate_post_author() from public, anon, authenticated, service_role;
revoke all on function private.validate_post_child() from public, anon, authenticated, service_role;
revoke all on function private.validate_post_integrity() from public, anon, authenticated, service_role;
revoke all on type public.post_type, public.post_recipient_mode from public, anon, service_role;
grant usage on type public.post_type, public.post_recipient_mode to authenticated;

create trigger validate_post_author before insert on public.posts
  for each row execute function private.validate_post_author();
create trigger validate_post_child before insert or update on public.post_children
  for each row execute function private.validate_post_child();
create constraint trigger posts_require_recipients after insert on public.posts
  deferrable initially deferred for each row execute function private.validate_post_integrity();
create constraint trigger post_children_integrity after insert or update or delete on public.post_children
  deferrable initially deferred for each row execute function private.validate_post_integrity();
create constraint trigger post_photos_integrity after insert or update or delete on public.post_photos
  deferrable initially deferred for each row execute function private.validate_post_integrity();
