create type public.relationship_type as enum ('mother', 'father', 'guardian');
create type public.invitation_status as enum ('pending', 'accepted', 'expired', 'cancelled');

create table public.parent_children (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.users(id) on delete restrict,
  child_id uuid not null references public.children(id) on delete restrict,
  relationship public.relationship_type not null,
  created_at timestamptz not null default now(),
  unique (parent_id, child_id)
);
create index parent_children_child_idx on public.parent_children(child_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children(id) on delete restrict,
  invited_by uuid not null references public.users(id) on delete restrict,
  full_name text not null check (length(full_name) between 1 and 160 and full_name = btrim(full_name) and full_name ~ '[^[:space:]]'),
  email text not null check (length(email) <= 254 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  relationship public.relationship_type not null,
  status public.invitation_status not null default 'pending',
  token_hash text not null check (token_hash ~ '^[a-f0-9]{64}$'),
  token_version integer not null default 1 check (token_version > 0),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references public.users(id) on delete restrict,
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'accepted', 'failed', 'unknown')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'accepted') = (accepted_at is not null and accepted_by is not null))
);
create unique index invitations_pending_email_idx on public.invitations(child_id, email) where status = 'pending';
create index invitations_invited_by_idx on public.invitations(invited_by);
create index invitations_accepted_by_idx on public.invitations(accepted_by);

create table private.invitation_deliveries (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  token_version integer not null,
  request_id uuid not null unique,
  requested_by uuid not null references public.users(id),
  kind text not null check (kind in ('create', 'renew')),
  ciphertext text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'failed', 'unknown', 'superseded')),
  provider_id text,
  lease_id uuid,
  lease_until timestamptz,
  attempted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (invitation_id, token_version)
);
create table private.invitation_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits integer not null default 1
);
create index invitation_limits_window_idx on private.invitation_limits(window_start);

alter table public.parent_children enable row level security;
alter table public.invitations enable row level security;
alter table private.invitation_deliveries enable row level security;
alter table private.invitation_limits enable row level security;
revoke all on public.parent_children, public.invitations, private.invitation_deliveries, private.invitation_limits from public, anon, authenticated, service_role;
grant select (id, child_id, invited_by, full_name, email, relationship, status, expires_at, accepted_at, accepted_by, delivery_status, created_at, updated_at)
  on public.invitations to authenticated;
grant select on public.parent_children to authenticated;

create policy staff_read_own_invitations on public.invitations for select to authenticated using (
  child_id in (select c.id from public.children c join public.rooms r on r.id = c.room_id
    where r.daycare_id = (select u.daycare_id from public.users u where u.id = (select auth.uid()) and u.status = 'active' and u.role in ('staff', 'admin')))
);
create policy staff_read_own_family on public.parent_children for select to authenticated using (
  child_id in (select c.id from public.children c join public.rooms r on r.id = c.room_id
    where r.daycare_id = (select u.daycare_id from public.users u where u.id = (select auth.uid()) and u.status = 'active' and u.role in ('staff', 'admin')))
);

create function private.validate_parent_child() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.users u join public.children c on c.id = new.child_id
    join public.rooms r on r.id = c.room_id where u.id = new.parent_id and u.role = 'parent' and u.daycare_id = r.daycare_id) then
    raise exception using errcode = '23514', message = 'Invalid family membership';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_parent_child() from public, anon, authenticated, service_role;
create trigger validate_parent_child before insert or update on public.parent_children for each row execute function private.validate_parent_child();

create function private.invitation_rate(p_key text, p_limit integer) returns boolean language plpgsql security invoker set search_path = '' as $$
declare count_now integer;
begin
  delete from private.invitation_limits where window_start < now() - interval '2 hours';
  insert into private.invitation_limits as limits(key) values (p_key)
    on conflict (key) do update set hits = case when limits.window_start < now() - interval '1 hour' then 1 else limits.hits + 1 end,
      window_start = case when limits.window_start < now() - interval '1 hour' then now() else limits.window_start end
    returning hits into count_now;
  return count_now <= p_limit;
end;
$$;
revoke all on function private.invitation_rate(text, integer) from public, anon, authenticated, service_role;

-- Solo el servidor llama a esta operación con una identidad que acaba de verificar.
create function private.invitation_command(p_operation text, p_actor uuid, p_id uuid, p_child uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  invitation public.invitations%rowtype;
  delivery private.invitation_deliveries%rowtype;
  actor public.users%rowtype;
  daycare uuid;
  account_id uuid;
  email_value text;
  name_value text;
  request_value uuid;
begin
  if p_operation in ('inspect', 'prepare', 'accept') then
    if not private.invitation_rate('token:' || coalesce(p_payload->>'hash', ''), 60) then
      return jsonb_build_object('ok', false, 'code', 'rate');
    end if;
    select * into invitation from public.invitations where id = p_id for update;
    if not found or invitation.token_hash is distinct from p_payload->>'hash' then
      return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;
    if invitation.status = 'accepted' then
      if p_operation = 'accept' and invitation.accepted_by = p_actor then
        return jsonb_build_object('ok', true, 'accepted', true);
      end if;
      if p_operation <> 'prepare' then return jsonb_build_object('ok', false, 'code', 'accepted'); end if;
    end if;
    if invitation.status = 'cancelled' then return jsonb_build_object('ok', false, 'code', 'cancelled'); end if;
    if invitation.status <> 'accepted' and invitation.expires_at <= now() then return jsonb_build_object('ok', false, 'code', 'expired'); end if;
    select r.daycare_id into daycare from public.children c join public.rooms r on r.id = c.room_id
      where c.id = invitation.child_id for share of c, r;
    if daycare is null then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
    if p_operation = 'inspect' then
      return jsonb_build_object('ok', true, 'name', invitation.full_name, 'daycare', (select name from public.daycares where id = daycare));
    end if;
    select id into account_id from auth.users where lower(email) = invitation.email;
    if account_id is not null then
      select * into actor from public.users where id = account_id for share;
      if not found or actor.role <> 'parent' or actor.status <> 'active' or actor.daycare_id <> daycare then
        return jsonb_build_object('ok', false, 'code', 'account');
      end if;
    end if;
    if p_operation = 'prepare' then
      return jsonb_build_object('ok', true, 'email', invitation.email, 'name', invitation.full_name, 'daycareId', daycare, 'existing', account_id is not null);
    end if;
    if account_id is null or account_id is distinct from p_actor or not exists
      (select 1 from auth.users where id = p_actor and email_confirmed_at is not null) then
      return jsonb_build_object('ok', false, 'code', 'account');
    end if;
    insert into public.parent_children(parent_id, child_id, relationship)
      values (p_actor, invitation.child_id, invitation.relationship) on conflict (parent_id, child_id) do nothing;
    update public.invitations set status = 'accepted', accepted_by = p_actor, accepted_at = now(), updated_at = now() where id = p_id;
    update private.invitation_deliveries set ciphertext = null where invitation_id = p_id;
    return jsonb_build_object('ok', true, 'accepted', true);
  end if;

  select * into actor from public.users where id = p_actor for share;
  if not found or actor.status <> 'active' or actor.role not in ('staff', 'admin') then
    return jsonb_build_object('ok', false, 'code', 'forbidden');
  end if;
  if not private.invitation_rate('actor:' || p_actor::text, 60) then return jsonb_build_object('ok', false, 'code', 'rate'); end if;
  if p_operation <> 'create' then
    select * into invitation from public.invitations where id = p_id for update;
    if not found then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
    p_child := invitation.child_id;
  end if;
  select r.daycare_id into daycare from public.children c join public.rooms r on r.id = c.room_id
    where c.id = p_child for update of c;
  if daycare is distinct from actor.daycare_id then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;

  if p_operation in ('create', 'renew') then
    request_value := (p_payload->>'requestId')::uuid;
    select * into delivery from private.invitation_deliveries where invitation_deliveries.request_id = request_value;
    if found then
      select * into invitation from public.invitations where id = delivery.invitation_id;
      if delivery.requested_by <> p_actor or delivery.kind <> p_operation or invitation.child_id <> p_child
        or (p_operation = 'renew' and invitation.id <> p_id)
        or (p_operation = 'create' and (invitation.email <> lower(btrim(p_payload->>'email')) or invitation.full_name <> btrim(p_payload->>'name') or invitation.relationship::text <> p_payload->>'relationship')) then
        return jsonb_build_object('ok', false, 'code', 'invalid');
      end if;
      return jsonb_build_object('ok', true, 'id', invitation.id);
    end if;
    if coalesce(p_payload->>'hash', '') !~ '^[a-f0-9]{64}$' or length(coalesce(p_payload->>'ciphertext', '')) not between 40 and 20000 then
      return jsonb_build_object('ok', false, 'code', 'invalid');
    end if;
    if p_operation = 'create' then
      email_value := lower(btrim(p_payload->>'email'));
      name_value := btrim(p_payload->>'name');
      if exists (select 1 from auth.users a join public.users u on u.id = a.id where lower(a.email) = email_value
        and (u.role <> 'parent' or u.status <> 'active' or u.daycare_id <> daycare)) then
        return jsonb_build_object('ok', false, 'code', 'account');
      end if;
      if exists (select 1 from public.parent_children pc join auth.users a on a.id = pc.parent_id where pc.child_id = p_child and lower(a.email) = email_value) then
        return jsonb_build_object('ok', false, 'code', 'linked');
      end if;
      update public.invitations set status = 'expired', updated_at = now() where child_id = p_child and status = 'pending' and expires_at <= now();
      if exists (select 1 from public.invitations where child_id = p_child and email = email_value and status = 'pending') then
        return jsonb_build_object('ok', false, 'code', 'duplicate');
      end if;
      insert into public.invitations(id, child_id, invited_by, full_name, email, relationship, token_hash)
        values (p_id, p_child, p_actor, name_value, email_value, (p_payload->>'relationship')::public.relationship_type, p_payload->>'hash') returning * into invitation;
    else
      if invitation.status not in ('pending', 'expired') then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
      if invitation.updated_at > now() - interval '1 minute' then return jsonb_build_object('ok', false, 'code', 'cooldown'); end if;
      update private.invitation_deliveries set ciphertext = null, status = 'superseded' where invitation_id = p_id;
      update public.invitations set token_hash = p_payload->>'hash', token_version = token_version + 1, status = 'pending',
        expires_at = now() + interval '7 days', delivery_status = 'pending', updated_at = now() where id = p_id returning * into invitation;
    end if;
    insert into private.invitation_deliveries(invitation_id, token_version, request_id, requested_by, kind, ciphertext)
      values (invitation.id, invitation.token_version, request_value, p_actor, p_operation, p_payload->>'ciphertext');
    return jsonb_build_object('ok', true, 'id', invitation.id);
  end if;

  if p_operation = 'cancel' then
    if invitation.status = 'accepted' then return jsonb_build_object('ok', false, 'code', 'accepted'); end if;
    update public.invitations set status = 'cancelled', updated_at = now() where id = p_id;
    update private.invitation_deliveries set ciphertext = null, status = 'superseded' where invitation_id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id);
  end if;
  if p_operation in ('claim', 'finish') then
    if invitation.status <> 'pending' or invitation.expires_at <= now() then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
    select * into delivery from private.invitation_deliveries where invitation_id = p_id and token_version = invitation.token_version for update;
    if p_operation = 'claim' then
      if delivery.status = 'accepted' then return jsonb_build_object('ok', true, 'sent', true); end if;
      if delivery.lease_until > now() then return jsonb_build_object('ok', false, 'code', 'busy'); end if;
      if delivery.created_at < now() - interval '23 hours 55 minutes' then return jsonb_build_object('ok', false, 'code', 'renew_required'); end if;
      update private.invitation_deliveries set lease_id = gen_random_uuid(), lease_until = now() + interval '30 seconds', attempted_at = now()
        where id = delivery.id returning * into delivery;
      return jsonb_build_object('ok', true, 'deliveryId', delivery.id, 'leaseId', delivery.lease_id, 'ciphertext', delivery.ciphertext);
    end if;
    if delivery.lease_id::text is distinct from p_payload->>'leaseId' or delivery.id::text is distinct from p_payload->>'deliveryId'
      or p_payload->>'status' not in ('accepted', 'unknown', 'failed') then return jsonb_build_object('ok', false, 'code', 'invalid'); end if;
    update private.invitation_deliveries set status = p_payload->>'status', provider_id = left(p_payload->>'providerId', 200), lease_until = null,
      ciphertext = case when p_payload->>'status' = 'accepted' then null else ciphertext end where id = delivery.id;
    update public.invitations set delivery_status = p_payload->>'status' where id = p_id;
    return jsonb_build_object('ok', true, 'id', p_id);
  end if;
  return jsonb_build_object('ok', false, 'code', 'invalid');
end;
$$;
revoke all on function private.invitation_command(text, uuid, uuid, uuid, jsonb) from public, anon, authenticated, service_role;
grant usage on schema private to service_role;
grant execute on function private.invitation_command(text, uuid, uuid, uuid, jsonb) to service_role;
create function public.invitation_command(p_operation text, p_actor uuid, p_id uuid, p_child uuid, p_payload jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.invitation_command(p_operation, p_actor, p_id, p_child, p_payload);
$$;
revoke all on function public.invitation_command(text, uuid, uuid, uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.invitation_command(text, uuid, uuid, uuid, jsonb) to service_role;

create function private.child_family(p_child uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare daycare uuid;
begin
  select daycare_id into daycare from public.users where id = (select auth.uid()) and status = 'active' and role in ('staff', 'admin');
  if daycare is null or not exists (select 1 from public.children c join public.rooms r on r.id = c.room_id where c.id = p_child and r.daycare_id = daycare) then
    raise exception using errcode = '42501', message = 'Not authorized';
  end if;
  return jsonb_build_object('parents', coalesce((select jsonb_agg(jsonb_build_object('id', pc.id, 'name', u.full_name, 'relationship', pc.relationship) order by pc.created_at, pc.id)
    from public.parent_children pc join public.users u on u.id = pc.parent_id where pc.child_id = p_child), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.full_name, 'email', i.email, 'relationship', i.relationship,
      'status', case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status::text end,
      'expiresAt', i.expires_at, 'deliveryStatus', i.delivery_status) order by i.created_at, i.id)
    from public.invitations i where i.child_id = p_child and i.status <> 'accepted'), '[]'::jsonb));
end;
$$;
revoke all on function private.child_family(uuid) from public, anon, authenticated, service_role;
grant usage on schema private to authenticated;
grant execute on function private.child_family(uuid) to authenticated;
create function public.child_family(p_child uuid) returns jsonb language sql security invoker set search_path = '' as $$ select private.child_family(p_child); $$;
revoke all on function public.child_family(uuid) from public, anon, authenticated, service_role;
grant execute on function public.child_family(uuid) to authenticated;
