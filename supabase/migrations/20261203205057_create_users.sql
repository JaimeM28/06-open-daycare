create type public.user_role as enum ('staff', 'parent', 'admin');
create type public.user_status as enum ('pending', 'active');

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  daycare_id uuid not null references public.daycares (id) on delete restrict,
  role public.user_role not null,
  status public.user_status not null default 'active',
  full_name text not null constraint users_full_name_not_blank check (full_name ~ '[^[:space:]]'),
  avatar_url text,
  notify_on_post boolean not null default true,
  daily_summary_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index users_daycare_id_idx on public.users (daycare_id);

alter table public.users enable row level security;
revoke all on table public.users from public, anon, authenticated, service_role;

create schema private;
revoke all on schema private from public, anon, authenticated, service_role;

create function private.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(new.raw_app_meta_data -> 'role') is distinct from 'string'
    or jsonb_typeof(new.raw_app_meta_data -> 'daycare_id') is distinct from 'string'
    or jsonb_typeof(new.raw_user_meta_data -> 'full_name') is distinct from 'string'
  then
    raise exception using
      errcode = '23514',
      message = 'User profile requires trusted role, daycare_id and a full_name string';
  end if;

  insert into public.users (id, daycare_id, role, full_name)
  values (
    new.id,
    (new.raw_app_meta_data ->> 'daycare_id')::uuid,
    (new.raw_app_meta_data ->> 'role')::public.user_role,
    regexp_replace(new.raw_user_meta_data ->> 'full_name', '^[[:space:]]+|[[:space:]]+$', '', 'g')
  );

  return new;
end;
$$;

revoke all on function private.create_user_profile() from public, anon, authenticated, service_role;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.create_user_profile();

create function private.set_user_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = clock_timestamp();
  return new;
end;
$$;

revoke all on function private.set_user_updated_at() from public, anon, authenticated, service_role;

create trigger on_user_updated
  before update on public.users
  for each row execute function private.set_user_updated_at();
