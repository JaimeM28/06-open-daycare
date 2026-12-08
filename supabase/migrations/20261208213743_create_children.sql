create type public.child_status as enum ('active', 'archived');

create table public.children (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete restrict,
  full_name text not null constraint children_name_valid check (
    full_name <> '' and full_name !~ '^[[:space:]]|[[:space:]]$'
  ),
  birth_date date not null constraint children_birth_date_valid check (
    birth_date between date '0001-01-01' and date '9999-12-31'
  ),
  enrolled_at date not null constraint children_enrolled_at_valid check (
    enrolled_at between date '0001-01-01' and date '9999-12-31'
    and enrolled_at >= birth_date
  ),
  medical_notes text,
  allergy_tags text[] not null default '{}',
  photo_consent boolean not null default false,
  status public.child_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint children_allergy_tags_valid check (
    coalesce(array_ndims(allergy_tags), 1) = 1
    and array_position(allergy_tags, null) is null
    and allergy_tags <@ array['peanut', 'tree_nuts', 'milk', 'lactose', 'egg', 'gluten', 'soy', 'fish', 'shellfish']::text[]
  )
);

create index children_room_id_idx on public.children (room_id);

create function private.validate_child_dates_and_stamp()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  business_today date := (clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if new.birth_date > business_today or new.enrolled_at > business_today then
    raise exception using errcode = '23514', message = 'Child dates cannot be in the future';
  end if;
  new.updated_at = clock_timestamp();
  return new;
end;
$$;

revoke all on function private.validate_child_dates_and_stamp() from public, anon, authenticated, service_role;
create trigger on_child_write
  before insert or update on public.children
  for each row execute function private.validate_child_dates_and_stamp();

alter table public.children enable row level security;
revoke all on public.children from public, anon, authenticated, service_role;
grant select on public.children to authenticated;
grant insert (room_id, full_name, birth_date, enrolled_at, medical_notes, allergy_tags, photo_consent)
  on public.children to authenticated;

create policy staff_read_own_children
  on public.children for select to authenticated
  using (
    room_id in (
      select r.id from public.rooms r
      where r.daycare_id = (
        select u.daycare_id from public.users u
        where u.id = (select auth.uid()) and u.status = 'active' and u.role in ('staff', 'admin')
      )
    )
  );

create policy staff_create_own_children
  on public.children for insert to authenticated
  with check (
    room_id in (
      select r.id from public.rooms r
      where r.daycare_id = (
        select u.daycare_id from public.users u
        where u.id = (select auth.uid()) and u.status = 'active' and u.role in ('staff', 'admin')
      )
    )
  );
