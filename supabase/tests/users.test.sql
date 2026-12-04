begin;

create temporary table users_test_baseline as
select (select count(*) from auth.users) as auth_count,
       (select count(*) from public.users) as profile_count;

do $$
declare
  test_daycare_id uuid := gen_random_uuid();
  user_id uuid := gen_random_uuid();
  second_user_id uuid := gen_random_uuid();
  invalid_user_id uuid;
  trusted_metadata jsonb;
  invalid_case jsonb;
  profile public.users%rowtype;
  previous_updated_at timestamptz;
  client_role text;
  operation text;
begin
  assert enum_range(null::public.user_role)::text = '{staff,parent,admin}', 'Unexpected user_role';
  assert enum_range(null::public.user_status)::text = '{pending,active}', 'Unexpected user_status';
  assert (select relrowsecurity from pg_class where oid = 'public.users'::regclass), 'RLS disabled';
  assert not exists (select from pg_policy where polrelid = 'public.users'::regclass), 'Unexpected client policies';
  assert (select array_agg(column_name::text order by ordinal_position) = array['id', 'daycare_id', 'role', 'status', 'full_name', 'avatar_url', 'notify_on_post', 'daily_summary_enabled', 'created_at', 'updated_at'] from information_schema.columns where table_schema = 'public' and table_name = 'users'), 'Unexpected columns';
  assert exists (select from pg_index where indrelid = 'public.users'::regclass and indexrelid = 'public.users_daycare_id_idx'::regclass and not indisunique), 'Missing nonunique daycare index';
  assert exists (select from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created' and tgdeferrable and tginitdeferred), 'Profile trigger is not initially deferred';

  foreach client_role in array array['anon', 'authenticated'] loop
    assert not has_schema_privilege(client_role, 'private', 'USAGE'), 'Private schema accessible';
    assert not has_function_privilege(client_role, 'private.create_user_profile()', 'EXECUTE'), 'Profile function executable';
    assert not has_function_privilege(client_role, 'private.set_user_updated_at()', 'EXECUTE'), 'Timestamp function executable';
    foreach operation in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
      assert not has_table_privilege(client_role, 'public.users', operation), 'Client table privilege';
    end loop;
  end loop;

  insert into public.daycares (id, name) values (test_daycare_id, 'SPEC 08 fictional daycare');
  trusted_metadata := jsonb_build_object('role', 'parent', 'daycare_id', test_daycare_id);
  insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
  values (user_id, '{}'::jsonb, jsonb_build_object('full_name', E' \tFictional Parent\n ', 'role', 'admin', 'daycare_id', gen_random_uuid(), 'status', 'pending'));

  assert not exists (select from public.users where id = user_id), 'Profile created before administrative metadata';
  update auth.users set raw_app_meta_data = trusted_metadata where id = user_id;
  set constraints auth.on_auth_user_created immediate;

  select * into strict profile from public.users where id = user_id;
  assert profile.role = 'parent' and profile.daycare_id = test_daycare_id, 'Untrusted authorization data accepted';
  assert profile.full_name = 'Fictional Parent', 'Name not trimmed';
  assert profile.status = 'active' and profile.avatar_url is null, 'Wrong profile defaults';
  assert profile.notify_on_post and profile.daily_summary_enabled, 'Wrong preference defaults';
  assert profile.created_at is not null and profile.updated_at is not null, 'Missing timestamps';

  insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
  values (second_user_id, trusted_metadata || '{"role":"staff"}', '{"full_name":"Fictional Staff"}');
  assert (select count(*) = 2 from public.users u where u.daycare_id = test_daycare_id), 'Many users per daycare rejected';

  previous_updated_at := profile.updated_at;
  update public.users set full_name = 'Updated Fictional Parent', updated_at = '2000-01-01' where id = user_id;
  assert (select updated_at > previous_updated_at and created_at = profile.created_at from public.users where id = user_id), 'Timestamp trigger failed';
  update auth.users set raw_app_meta_data = trusted_metadata || '{"role":"admin"}', raw_user_meta_data = '{"full_name":"Changed Metadata"}' where id = user_id;
  assert (select role = 'parent' and full_name = 'Updated Fictional Parent' from public.users where id = user_id), 'Metadata updates synchronized unexpectedly';

  for invalid_case in
    select value from jsonb_array_elements(jsonb_build_array(
      jsonb_build_object('app', '{}'::jsonb, 'user', jsonb_build_object('full_name', 'Fictional', 'role', 'admin', 'daycare_id', test_daycare_id)),
      jsonb_build_object('app', trusted_metadata - 'role', 'user', '{"full_name":"Fictional"}'::jsonb),
      jsonb_build_object('app', trusted_metadata - 'daycare_id', 'user', '{"full_name":"Fictional"}'::jsonb),
      jsonb_build_object('app', trusted_metadata, 'user', '{}'::jsonb),
      jsonb_build_object('app', trusted_metadata, 'user', '{"full_name":null}'::jsonb),
      jsonb_build_object('app', trusted_metadata, 'user', '{"full_name":123}'::jsonb),
      jsonb_build_object('app', trusted_metadata, 'user', '{"full_name":""}'::jsonb),
      jsonb_build_object('app', trusted_metadata, 'user', jsonb_build_object('full_name', E' \t\n')),
      jsonb_build_object('app', trusted_metadata || '{"role":"owner"}', 'user', '{"full_name":"Fictional"}'::jsonb),
      jsonb_build_object('app', trusted_metadata || '{"daycare_id":"invalid"}', 'user', '{"full_name":"Fictional"}'::jsonb),
      jsonb_build_object('app', trusted_metadata || jsonb_build_object('daycare_id', gen_random_uuid()), 'user', '{"full_name":"Fictional"}'::jsonb)
    ))
  loop
    invalid_user_id := gen_random_uuid();
    begin
      set constraints auth.on_auth_user_created deferred;
      insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
      values (invalid_user_id, invalid_case -> 'app', invalid_case -> 'user');
      set constraints auth.on_auth_user_created immediate;
      raise exception 'Invalid signup accepted';
    exception when check_violation or not_null_violation or invalid_text_representation or foreign_key_violation then
      null;
    end;
    assert not exists (select from auth.users where id = invalid_user_id), 'Invalid Auth account persisted';
    assert not exists (select from public.users where id = invalid_user_id), 'Invalid profile persisted';
  end loop;

  set constraints auth.on_auth_user_created deferred;
  invalid_user_id := gen_random_uuid();
  insert into auth.users (id, raw_app_meta_data, raw_user_meta_data)
  values (invalid_user_id, '{}'::jsonb, '{}'::jsonb);
  delete from auth.users where id = invalid_user_id;
  set constraints auth.on_auth_user_created immediate;
  assert not exists (select from public.users where id = invalid_user_id), 'Deleted account produced a profile';

  begin
    delete from public.daycares where id = test_daycare_id;
    raise exception 'Daycare deletion allowed';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.users (id, daycare_id, role, full_name) values (gen_random_uuid(), test_daycare_id, 'parent', 'Orphan');
    raise exception 'Orphan profile allowed';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.users set daycare_id = null where id = user_id;
    raise exception 'Null daycare allowed';
  exception when not_null_violation then null;
  end;
  begin
    update public.users set full_name = E' \t\n' where id = user_id;
    raise exception 'Blank name allowed';
  exception when check_violation then null;
  end;

  delete from auth.users where id in (user_id, second_user_id);
  assert not exists (select from public.users where id in (user_id, second_user_id)), 'Profile cascade failed';
  delete from public.daycares where id = test_daycare_id;
  assert (select count(*) from auth.users) = (select auth_count from users_test_baseline), 'Auth count changed';
  assert (select count(*) from public.users) = (select profile_count from users_test_baseline), 'Profile count changed';
end;
$$;

select 'users schema, triggers, metadata validation, permissions and cleanup passed' as result;
rollback;
