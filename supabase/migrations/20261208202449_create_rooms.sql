create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  daycare_id uuid not null references public.daycares(id) on delete restrict,
  name text not null,
  created_at timestamptz not null default now(),
  constraint rooms_name_valid check (
    char_length(name) between 1 and 80
    and name !~ '^[[:space:]]|[[:space:]]$'
  )
);

create index rooms_daycare_id_idx on public.rooms (daycare_id);

alter table public.rooms enable row level security;
revoke all on public.rooms from public, anon, authenticated, service_role;
grant select, delete on public.rooms to authenticated;
grant insert (daycare_id, name), update (name) on public.rooms to authenticated;

create policy rooms_read_own_daycare
  on public.rooms for select to authenticated
  using (
    daycare_id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active'
        and u.role in ('staff', 'admin')
    )
  );

create policy admins_create_own_rooms
  on public.rooms for insert to authenticated
  with check (
    daycare_id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active' and u.role = 'admin'
    )
  );

create policy admins_rename_own_rooms
  on public.rooms for update to authenticated
  using (
    daycare_id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active' and u.role = 'admin'
    )
  )
  with check (
    daycare_id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active' and u.role = 'admin'
    )
  );

create policy admins_delete_own_rooms
  on public.rooms for delete to authenticated
  using (
    daycare_id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active' and u.role = 'admin'
    )
  );
