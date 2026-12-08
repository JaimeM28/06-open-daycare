grant select (id, daycare_id, role, status, full_name) on public.users to authenticated;
grant select (id, name) on public.daycares to authenticated;

create policy users_read_own_profile
  on public.users for select to authenticated
  using (id = (select auth.uid()));

create policy staff_read_own_daycare
  on public.daycares for select to authenticated
  using (
    id = (
      select u.daycare_id from public.users u
      where u.id = (select auth.uid())
        and u.status = 'active'
        and u.role in ('staff', 'admin')
    )
  );
