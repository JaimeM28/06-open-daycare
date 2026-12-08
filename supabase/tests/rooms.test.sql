begin;

insert into public.daycares (id, name) values
  ('a1000000-0000-4000-8000-000000000001', 'SPEC10 Fictional A'),
  ('a1000000-0000-4000-8000-000000000002', 'SPEC10 Fictional B'),
  ('a1000000-0000-4000-8000-000000000003', 'SPEC10 Fictional Without Users');

insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
select id::uuid, jsonb_build_object('role', role, 'daycare_id', daycare),
  '{"full_name":"SPEC10 Fictional User"}'::jsonb
from (values
  ('a2000000-0000-4000-8000-000000000001', 'admin', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000002', 'staff', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000003', 'parent', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000004', 'admin', 'a1000000-0000-4000-8000-000000000001'),
  ('a2000000-0000-4000-8000-000000000005', 'admin', 'a1000000-0000-4000-8000-000000000002')
) as fixtures(id, role, daycare);
set constraints auth.on_auth_user_created immediate;
update public.users set status = 'pending' where id = 'a2000000-0000-4000-8000-000000000004';

insert into public.rooms (id, daycare_id, name) values
  ('a3000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'Same name'),
  ('a3000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'Same name'),
  ('a3000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000002', 'Other daycare'),
  ('a3000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000003', 'No users');

set local role authenticated;
do $$
declare
  fixture record;
  affected integer;
  new_id uuid;
  invalid_name text;
begin
  for fixture in select * from (values
    ('a2000000-0000-4000-8000-000000000001', 2, true),
    ('a2000000-0000-4000-8000-000000000002', 2, false),
    ('a2000000-0000-4000-8000-000000000003', 0, false),
    ('a2000000-0000-4000-8000-000000000004', 0, false),
    ('a2000000-0000-4000-8000-000000000005', 1, false)
  ) as cases(user_id, visible, can_manage_first_daycare)
  loop
    perform set_config('request.jwt.claim.sub', fixture.user_id, true);
    assert (select count(*) from public.rooms) = fixture.visible, 'Wrong room visibility';
    if fixture.can_manage_first_daycare then
      insert into public.rooms (daycare_id, name)
        values ('a1000000-0000-4000-8000-000000000001', repeat('A', 80)) returning id into new_id;
      update public.rooms set name = 'Renamed' where id = new_id;
      get diagnostics affected = row_count;
      assert affected = 1, 'Admin cannot rename own room';
      delete from public.rooms where id = new_id;
      get diagnostics affected = row_count;
      assert affected = 1, 'Admin cannot delete own room';
    else
      begin
        insert into public.rooms (daycare_id, name)
          values ('a1000000-0000-4000-8000-000000000001', 'Forbidden');
        raise exception 'Unauthorized insert succeeded';
      exception when insufficient_privilege then null;
      end;
      update public.rooms set name = 'Forbidden' where id = 'a3000000-0000-4000-8000-000000000001';
      get diagnostics affected = row_count;
      assert affected = 0, 'Unauthorized rename succeeded';
      delete from public.rooms where id = 'a3000000-0000-4000-8000-000000000001';
      get diagnostics affected = row_count;
      assert affected = 0, 'Unauthorized delete succeeded';
    end if;
  end loop;

  perform set_config('request.jwt.claim.sub', 'a2000000-0000-4000-8000-000000000001', true);
  begin
    insert into public.rooms (daycare_id, name)
      values ('a1000000-0000-4000-8000-000000000002', 'Forbidden');
    raise exception 'Cross-tenant insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.rooms set daycare_id = 'a1000000-0000-4000-8000-000000000002'
    where id = 'a3000000-0000-4000-8000-000000000001';
    raise exception 'Daycare reassignment succeeded';
  exception when insufficient_privilege then null;
  end;
  foreach invalid_name in array array['', ' ', E'\t', ' leading', 'trailing ', repeat('A', 81)]
  loop
    begin
      insert into public.rooms (daycare_id, name)
        values ('a1000000-0000-4000-8000-000000000001', invalid_name);
      raise exception 'Invalid name accepted';
    exception when check_violation then null;
    end;
  end loop;
  assert not has_column_privilege('authenticated', 'public.rooms', 'id', 'INSERT'), 'Can choose room UUID';
  assert not has_column_privilege('authenticated', 'public.rooms', 'created_at', 'UPDATE'), 'Can change creation time';
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(*) from public.rooms) = 0, 'Missing identity can read rooms';
end;
$$;
reset role;

update public.users set role = 'staff' where id = 'a2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2000000-0000-4000-8000-000000000001', true);
do $$
declare affected integer;
begin
  assert (select count(*) from public.rooms) = 2, 'Demoted admin lost staff read access';
  update public.rooms set name = 'Forbidden' where id = 'a3000000-0000-4000-8000-000000000001';
  get diagnostics affected = row_count;
  assert affected = 0, 'Demoted admin retained write access';
end;
$$;
reset role;

update public.users set role = 'admin', status = 'pending' where id = 'a2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'a2000000-0000-4000-8000-000000000001', true);
do $$
begin
  assert (select count(*) from public.rooms) = 0, 'Changed status retained access';
  begin
    insert into public.rooms (daycare_id, name)
      values ('a1000000-0000-4000-8000-000000000001', 'Forbidden');
    raise exception 'Pending admin inserted a room';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

do $$
begin
  assert not has_any_column_privilege('anon', 'public.rooms', 'SELECT'), 'Anonymous access';
  assert not has_table_privilege('authenticated', 'public.rooms', 'TRUNCATE'), 'Can truncate rooms';
  begin
    delete from public.daycares where id = 'a1000000-0000-4000-8000-000000000003';
    raise exception 'Referenced daycare deleted';
  exception when foreign_key_violation then null;
  end;
end;
$$;

select 'rooms: roles, tenant isolation, CRUD, immutable columns, names and status checks passed' as result;
rollback;
