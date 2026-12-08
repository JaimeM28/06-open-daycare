begin;

insert into public.daycares (id, name) values
  ('b1000000-0000-4000-8000-000000000001', 'SPEC11 Fictional A'),
  ('b1000000-0000-4000-8000-000000000002', 'SPEC11 Fictional B');

insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
select id::uuid, jsonb_build_object('role', role, 'daycare_id', daycare),
  '{"full_name":"SPEC11 Fictional User"}'::jsonb
from (values
  ('b2000000-0000-4000-8000-000000000001', 'admin', 'b1000000-0000-4000-8000-000000000001'),
  ('b2000000-0000-4000-8000-000000000002', 'staff', 'b1000000-0000-4000-8000-000000000001'),
  ('b2000000-0000-4000-8000-000000000003', 'parent', 'b1000000-0000-4000-8000-000000000001'),
  ('b2000000-0000-4000-8000-000000000004', 'admin', 'b1000000-0000-4000-8000-000000000001'),
  ('b2000000-0000-4000-8000-000000000005', 'admin', 'b1000000-0000-4000-8000-000000000002')
) as fixtures(id, role, daycare);
set constraints auth.on_auth_user_created immediate;
update public.users set status = 'pending' where id = 'b2000000-0000-4000-8000-000000000004';

insert into public.rooms (id, daycare_id, name) values
  ('b3000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'SPEC11 A'),
  ('b3000000-0000-4000-8000-000000000002', 'b1000000-0000-4000-8000-000000000002', 'SPEC11 B'),
  ('b3000000-0000-4000-8000-000000000003', 'b1000000-0000-4000-8000-000000000001', 'SPEC11 Archived');

insert into public.children (room_id, full_name, birth_date, enrolled_at, status) values
  ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Fictional Child', '2020-01-01', '2020-01-01', 'active'),
  ('b3000000-0000-4000-8000-000000000002', 'SPEC11 Fictional Child', '2020-01-01', '2020-01-01', 'active'),
  ('b3000000-0000-4000-8000-000000000003', 'SPEC11 Fictional Child', '2020-01-01', '2020-01-01', 'archived');

set local role authenticated;
do $$
declare
  fixture record;
  new_id uuid;
  invalid_name text;
  invalid_tags text[];
  business_today date := (clock_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  for fixture in select * from (values
    ('b2000000-0000-4000-8000-000000000001', 2, true),
    ('b2000000-0000-4000-8000-000000000002', 2, true),
    ('b2000000-0000-4000-8000-000000000003', 0, false),
    ('b2000000-0000-4000-8000-000000000004', 0, false),
    ('b2000000-0000-4000-8000-000000000005', 1, false),
    ('b2000000-0000-4000-8000-000000000099', 0, false)
  ) as cases(user_id, visible, can_create_first_daycare)
  loop
    perform set_config('request.jwt.claim.sub', fixture.user_id, true);
    assert (select count(*) from public.children where full_name = 'SPEC11 Fictional Child') = fixture.visible,
      'Wrong child visibility';
    if fixture.can_create_first_daycare then
      insert into public.children (room_id, full_name, birth_date, enrolled_at)
        values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Created', '2020-02-29', business_today)
        returning id into new_id;
      assert (select photo_consent = false and status = 'active' and allergy_tags = '{}'::text[]
        and created_at is not null and updated_at is not null from public.children where id = new_id),
        'Wrong defaults or missing insert result';
    else
      begin
        insert into public.children (room_id, full_name, birth_date, enrolled_at)
          values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Forbidden', '2020-01-01', business_today);
        raise exception 'Unauthorized child insert succeeded';
      exception when insufficient_privilege then null;
      end;
    end if;
    begin
      update public.children set full_name = 'SPEC11 Forbidden' where id = new_id;
      raise exception 'Client updated a child';
    exception when insufficient_privilege then null;
    end;
    begin
      delete from public.children where id = new_id;
      raise exception 'Client deleted a child';
    exception when insufficient_privilege then null;
    end;
  end loop;

  perform set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000001', true);
  begin
    insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000002', 'SPEC11 Forbidden', '2020-01-01', business_today);
    raise exception 'Cross-tenant insert succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000099', 'SPEC11 Forbidden', '2020-01-01', business_today);
    raise exception 'Missing room accepted';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
  begin
    insert into public.children (full_name, birth_date, enrolled_at)
      values ('SPEC11 Forbidden', '2020-01-01', business_today);
    raise exception 'Child without room accepted';
  exception when not_null_violation or insufficient_privilege then null;
  end;
  foreach invalid_name in array array['', ' ', E'\t', ' leading', 'trailing ']
  loop
    begin
      insert into public.children (room_id, full_name, birth_date, enrolled_at)
        values ('b3000000-0000-4000-8000-000000000001', invalid_name, '2020-01-01', business_today);
      raise exception 'Invalid name accepted';
    exception when check_violation then null;
    end;
  end loop;
  for fixture in select * from (values
    (business_today + 1, business_today + 1),
    (date '2020-01-01', business_today + 1),
    (date '2020-01-02', date '2020-01-01'),
    ('infinity'::date, 'infinity'::date),
    ('-infinity'::date, business_today)
  ) as cases(birth_date, enrolled_at)
  loop
    begin
      insert into public.children (room_id, full_name, birth_date, enrolled_at)
        values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Invalid date', fixture.birth_date, fixture.enrolled_at);
      raise exception 'Invalid dates accepted';
    exception when check_violation then null;
    end;
  end loop;
  begin
    execute $query$insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Invalid date', '2023-02-29', '2024-01-01')$query$;
    raise exception 'Invalid calendar date accepted';
  exception when datetime_field_overflow then null;
  end;
  foreach invalid_tags slice 1 in array array[array['unknown'], array['Maní'], array[null::text]]
  loop
    begin
      insert into public.children (room_id, full_name, birth_date, enrolled_at, allergy_tags)
        values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Invalid tags', '2020-01-01', business_today, invalid_tags);
      raise exception 'Invalid allergies accepted';
    exception when check_violation then null;
    end;
  end loop;
  insert into public.children (room_id, full_name, birth_date, enrolled_at, allergy_tags, photo_consent)
    values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Created', '2020-02-29', business_today,
      array['peanut', 'tree_nuts', 'milk', 'lactose', 'egg', 'gluten', 'soy', 'fish', 'shellfish'], true)
    returning id into new_id;
  assert (select photo_consent and cardinality(allergy_tags) = 9 from public.children where id = new_id),
    'Valid consent or allergy catalog rejected';
  assert (select count(*) from public.children where full_name = 'SPEC11 Created') = 3, 'Homonyms merged';
  assert not has_column_privilege('authenticated', 'public.children', 'id', 'INSERT'), 'Can choose child UUID';
  assert not has_column_privilege('authenticated', 'public.children', 'status', 'INSERT'), 'Can choose child status';
  assert not has_column_privilege('authenticated', 'public.children', 'created_at', 'INSERT'), 'Can choose creation time';
  assert not has_column_privilege('authenticated', 'public.children', 'updated_at', 'INSERT'), 'Can choose update time';
  assert not has_table_privilege('authenticated', 'public.children', 'TRUNCATE'), 'Can truncate children';

  for fixture in select id from public.rooms where id in
    ('b3000000-0000-4000-8000-000000000001', 'b3000000-0000-4000-8000-000000000003')
  loop
    begin
      delete from public.rooms where id = fixture.id;
      raise exception 'Room with active or archived child deleted';
    exception when foreign_key_violation then null;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
  assert (select count(*) from public.children) = 0, 'Missing identity can read children';
end;
$$;
reset role;

update public.children set medical_notes = 'SPEC11 Updated'
  where room_id = 'b3000000-0000-4000-8000-000000000003';
do $$
begin
  assert (select updated_at > created_at from public.children
    where room_id = 'b3000000-0000-4000-8000-000000000003'), 'Update timestamp was not refreshed';
end;
$$;

update public.users set role = 'parent' where id = 'b2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b2000000-0000-4000-8000-000000000001', true);
do $$
begin
  assert (select count(*) from public.children) = 0, 'Changed role retained access';
  begin
    insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Forbidden', '2020-01-01', '2020-01-01');
    raise exception 'Changed role retained insert access';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

update public.users set role = 'admin', status = 'pending' where id = 'b2000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$
begin
  assert (select count(*) from public.children) = 0, 'Changed status retained access';
  begin
    insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Forbidden', '2020-01-01', '2020-01-01');
    raise exception 'Changed status retained insert access';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role anon;
do $$
begin
  begin
    perform id from public.children;
    raise exception 'Anonymous read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.children (room_id, full_name, birth_date, enrolled_at)
      values ('b3000000-0000-4000-8000-000000000001', 'SPEC11 Forbidden', '2020-01-01', '2020-01-01');
    raise exception 'Anonymous insert succeeded';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

select 'children: isolation, roles, constraints, consent, homonyms, timestamps and restrictive FK passed' as result;
rollback;
