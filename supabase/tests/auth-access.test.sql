begin;

insert into public.daycares (id, name) values
  ('90000000-0000-4000-8000-000000000001', 'SPEC09 Fictional A'),
  ('90000000-0000-4000-8000-000000000002', 'SPEC09 Fictional B');

insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
select id::uuid, jsonb_build_object('role', role, 'daycare_id', daycare), '{"full_name":"SPEC09 Fictional User"}'::jsonb
from (values
  ('91000000-0000-4000-8000-000000000001', 'staff', '90000000-0000-4000-8000-000000000001'),
  ('91000000-0000-4000-8000-000000000002', 'admin', '90000000-0000-4000-8000-000000000002'),
  ('91000000-0000-4000-8000-000000000003', 'parent', '90000000-0000-4000-8000-000000000001'),
  ('91000000-0000-4000-8000-000000000004', 'staff', '90000000-0000-4000-8000-000000000001')
) as fixtures(id, role, daycare);

set constraints auth.on_auth_user_created immediate;
update public.users set status = 'pending' where id = '91000000-0000-4000-8000-000000000004';

set local role authenticated;
do $$
declare
  fixture record;
  visible_daycares integer;
begin
  for fixture in select * from (values
    ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 1),
    ('91000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000002', 1),
    ('91000000-0000-4000-8000-000000000003', '', 0),
    ('91000000-0000-4000-8000-000000000004', '', 0)
  ) as cases(user_id, daycare_id, expected_daycares)
  loop
    perform set_config('request.jwt.claim.sub', fixture.user_id, true);
    assert (select count(id) = 1 from public.users), 'Can read another profile or cannot read own';
    assert (select id::text = fixture.user_id from public.users), 'Wrong profile';
    select count(id) into visible_daycares from public.daycares;
    assert visible_daycares = fixture.expected_daycares, 'Unexpected daycare access';
    if visible_daycares = 1 then
      assert (select id::text = fixture.daycare_id from public.daycares), 'Wrong daycare';
    end if;
  end loop;

  assert not has_column_privilege('authenticated', 'public.users', 'avatar_url', 'SELECT'), 'Excess profile columns';
  assert not has_column_privilege('authenticated', 'public.daycares', 'created_at', 'SELECT'), 'Excess daycare columns';
  assert not has_table_privilege('authenticated', 'public.users', 'INSERT'), 'Can insert profiles';
  assert not has_table_privilege('authenticated', 'public.users', 'UPDATE'), 'Can update profiles';
  assert not has_table_privilege('authenticated', 'public.users', 'DELETE'), 'Can delete profiles';
  assert not has_table_privilege('authenticated', 'public.daycares', 'INSERT'), 'Can insert daycares';
  assert not has_table_privilege('authenticated', 'public.daycares', 'UPDATE'), 'Can update daycares';
  assert not has_table_privilege('authenticated', 'public.daycares', 'DELETE'), 'Can delete daycares';

  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(id) = 0 from public.users), 'Missing identity can read profiles';
  assert (select count(id) = 0 from public.daycares), 'Missing identity can read daycares';
end;
$$;
reset role;

do $$
begin
  assert not has_any_column_privilege('anon', 'public.users', 'SELECT'), 'Anonymous profile access';
  assert not has_any_column_privilege('anon', 'public.daycares', 'SELECT'), 'Anonymous daycare access';
end;
$$;

select 'own profile, own daycare, role, status, column grants and read-only access passed' as result;
rollback;
