begin;

create function pg_temp.expect_post_failure(command text, expected_codes text[])
returns void language plpgsql security invoker as $$
begin
  execute command;
  set constraints all immediate;
  raise exception 'Expected SQL failure did not occur';
exception when others then
  if sqlstate = any(expected_codes) then return; end if;
  raise;
end;
$$;

insert into public.daycares(id, name) values
  ('d1000000-0000-4000-8000-000000000001', 'SPEC13 Fictional A'),
  ('d1000000-0000-4000-8000-000000000002', 'SPEC13 Fictional B');
insert into auth.users(id, raw_app_meta_data, raw_user_meta_data)
select id::uuid, jsonb_build_object('role', role, 'daycare_id', daycare),
  '{"full_name":"SPEC13 Fictional User"}'::jsonb
from (values
  ('d2000000-0000-4000-8000-000000000001', 'admin', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000002', 'staff', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000003', 'parent', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000004', 'staff', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000005', 'admin', 'd1000000-0000-4000-8000-000000000002')
) as fixtures(id, role, daycare);
set constraints auth.on_auth_user_created immediate;
update public.users set status = 'pending' where id = 'd2000000-0000-4000-8000-000000000004';
insert into public.rooms(id, daycare_id, name) values
  ('d3000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'SPEC13 A'),
  ('d3000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'SPEC13 A2'),
  ('d3000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000002', 'SPEC13 B'),
  ('d3000000-0000-4000-8000-000000000004', 'd1000000-0000-4000-8000-000000000001', 'SPEC13 Empty');
insert into public.children(id, room_id, full_name, birth_date, enrolled_at, photo_consent, status) values
  ('d4000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'SPEC13 Child 1', '2020-01-01', '2020-01-01', true, 'active'),
  ('d4000000-0000-4000-8000-000000000002', 'd3000000-0000-4000-8000-000000000001', 'SPEC13 Child 2', '2020-01-01', '2020-01-01', true, 'active'),
  ('d4000000-0000-4000-8000-000000000003', 'd3000000-0000-4000-8000-000000000002', 'SPEC13 Child 3', '2020-01-01', '2020-01-01', false, 'active'),
  ('d4000000-0000-4000-8000-000000000004', 'd3000000-0000-4000-8000-000000000003', 'SPEC13 Child 4', '2020-01-01', '2020-01-01', true, 'active'),
  ('d4000000-0000-4000-8000-000000000005', 'd3000000-0000-4000-8000-000000000001', 'SPEC13 Archived', '2020-01-01', '2020-01-01', false, 'archived');

select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000001', true);
insert into public.posts(id, daycare_id, author_id, type, text, recipient_mode, room_id, created_at) values
  ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', E'SPEC13 Text\nSecond line', 'children', null, '2000-01-01'),
  ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'food', 'SPEC13 Room', 'room', 'd3000000-0000-4000-8000-000000000001', default);
insert into public.post_children(post_id, child_id) values
  ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001'),
  ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000003'),
  ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000001'),
  ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000002');
insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
select 'd5000000-0000-4000-8000-000000000002',
  'd1000000-0000-4000-8000-000000000001/d5000000-0000-4000-8000-000000000002/' ||
    'd6000000-0000-4000-8000-' || lpad(position::text, 12, '0') || '.jpg',
  position, 'image/jpeg', 5000000
from generate_series(0, 4) as position;

select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000005', true);
insert into public.posts(id, daycare_id, author_id, type, text, recipient_mode)
values ('d5000000-0000-4000-8000-000000000003', 'd1000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000005', 'photo', 'SPEC13 Photo without file', 'children');
insert into public.post_children values ('d5000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000004');
set constraints all immediate;
set constraints all deferred;

do $$
begin
  assert (select created_at > '2000-01-01' from public.posts where id = 'd5000000-0000-4000-8000-000000000001'), 'Client selected post date';
  assert (select text = E'SPEC13 Text\nSecond line' from public.posts where id = 'd5000000-0000-4000-8000-000000000001'), 'Newline lost';
  assert (select count(*) from public.post_photos) = 5, 'Five photos rejected';
end;
$$;

-- Los clientes solo leen; las operaciones controladas de publicación se añaden en pasos posteriores.
set local role authenticated;
do $$
declare
  fixture record;
  table_name text;
begin
  for fixture in select * from (values
    ('d2000000-0000-4000-8000-000000000001', 2, 4, 5),
    ('d2000000-0000-4000-8000-000000000002', 2, 4, 5),
    ('d2000000-0000-4000-8000-000000000003', 0, 0, 0),
    ('d2000000-0000-4000-8000-000000000004', 0, 0, 0),
    ('d2000000-0000-4000-8000-000000000005', 1, 1, 0),
    ('d2000000-0000-4000-8000-000000000099', 0, 0, 0),
    ('', 0, 0, 0)
  ) as cases(user_id, posts, recipients, photos)
  loop
    perform set_config('request.jwt.claim.sub', fixture.user_id, true);
    assert (select count(*) from public.posts) = fixture.posts, 'Wrong post visibility';
    assert (select count(*) from public.post_children) = fixture.recipients, 'Wrong recipient visibility';
    assert (select count(*) from public.post_photos) = fixture.photos, 'Wrong photo visibility';
    foreach table_name in array array['posts', 'post_children', 'post_photos'] loop
      perform pg_temp.expect_post_failure(format('delete from public.%I where false', table_name), array['42501']);
      perform pg_temp.expect_post_failure(format('insert into public.%I default values', table_name), array['42501']);
      assert not has_table_privilege('authenticated', 'public.' || table_name, 'TRUNCATE'), 'Client can truncate posts';
      assert not has_table_privilege('authenticated', 'public.' || table_name, 'UPDATE'), 'Client can update posts';
    end loop;
  end loop;
end;
$$;
reset role;

do $$
declare
  client_role text;
  table_name text;
  function_name text;
begin
  foreach client_role in array array['anon', 'service_role'] loop
    foreach table_name in array array['posts', 'post_children', 'post_photos'] loop
      assert not has_table_privilege(client_role, 'public.' || table_name, 'SELECT'), 'Privileged or anonymous read granted';
      assert not has_table_privilege(client_role, 'public.' || table_name, 'INSERT'), 'Unexpected insert granted';
    end loop;
  end loop;
  foreach client_role in array array['anon', 'authenticated', 'service_role'] loop
    foreach function_name in array array['validate_post_author', 'validate_post_child', 'validate_post_integrity'] loop
      assert not has_function_privilege(client_role, 'private.' || function_name || '()', 'EXECUTE'), 'Client can execute trigger helper';
    end loop;
  end loop;
end;
$$;

select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000001', true);
do $$
declare
  actor_id text;
begin
  foreach actor_id in array array[
    'd2000000-0000-4000-8000-000000000003',
    'd2000000-0000-4000-8000-000000000004',
    'd2000000-0000-4000-8000-000000000099'
  ] loop
    perform set_config('request.jwt.claim.sub', actor_id, true);
    perform pg_temp.expect_post_failure(format(
      'insert into public.posts(daycare_id, author_id, type, text, recipient_mode) values (%L, %L, %L, %L, %L)',
      'd1000000-0000-4000-8000-000000000001', actor_id, 'activity', 'Unauthorized author', 'children'
    ), array['42501']);
  end loop;
  perform set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000001', true);
end;
$$;
do $$
declare
  invalid_text text;
  category public.post_type;
  publication_id uuid;
begin
  foreach invalid_text in array array['', ' ', E'\t', U&'\00A0', U&'\FEFF', ' leading', 'trailing ', repeat('x', 3001)] loop
    perform pg_temp.expect_post_failure(format(
      'insert into public.posts(daycare_id, author_id, type, text, recipient_mode) values (%L, %L, %L, %L, %L)',
      'd1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', invalid_text, 'children'
    ), array['23514']);
  end loop;
  foreach category in array enum_range(null::public.post_type) loop
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
      values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', category, repeat('x', 3000), 'children')
      returning id into publication_id;
    insert into public.post_children values (publication_id, 'd4000000-0000-4000-8000-000000000003');
  end loop;
  set constraints all immediate;
  set constraints all deferred;

  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'No recipients', 'children')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000002', 'activity', 'Wrong author', 'children')
  $query$, array['42501']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000002', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Wrong daycare', 'children')
  $query$, array['42501']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Missing room', 'room')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode, room_id)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Foreign room', 'room', 'd3000000-0000-4000-8000-000000000003')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode, room_id)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Unexpected room', 'children', 'd3000000-0000-4000-8000-000000000001')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'meal', 'Unknown category', 'children')
  $query$, array['22P02']);
  perform pg_temp.expect_post_failure($query$
    do $attempt$
    declare publication_id uuid;
    begin
      insert into public.posts(daycare_id, author_id, type, text, recipient_mode, room_id)
      values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Incomplete snapshot', 'room', 'd3000000-0000-4000-8000-000000000001')
      returning id into publication_id;
      insert into public.post_children values (publication_id, 'd4000000-0000-4000-8000-000000000001');
    end;
    $attempt$
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode, room_id)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Empty snapshot', 'room', 'd3000000-0000-4000-8000-000000000004')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    do $attempt$
    declare publication_id uuid;
    begin
      insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
      values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'Archived during transaction', 'children')
      returning id into publication_id;
      insert into public.post_children values (publication_id, 'd4000000-0000-4000-8000-000000000001');
      update public.children set status = 'archived' where id = 'd4000000-0000-4000-8000-000000000001';
    end;
    $attempt$
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_children values ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001')
  $query$, array['23505']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_children values ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000004')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_children values ('d5000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000005')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_children values ('d5000000-0000-4000-8000-000000000002', 'd4000000-0000-4000-8000-000000000003')
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    delete from public.post_children where post_id = 'd5000000-0000-4000-8000-000000000001'
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    delete from public.post_children where post_id = 'd5000000-0000-4000-8000-000000000002' and child_id = 'd4000000-0000-4000-8000-000000000001'
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    delete from public.children where id = 'd4000000-0000-4000-8000-000000000001'
  $query$, array['23503']);
  perform pg_temp.expect_post_failure($query$
    update public.post_children set child_id = 'd4000000-0000-4000-8000-000000000002'
    where post_id = 'd5000000-0000-4000-8000-000000000001' and child_id = 'd4000000-0000-4000-8000-000000000001'
  $query$, array['23514']);
end;
$$;

do $$
declare
  fixture record;
  base_path text := 'd1000000-0000-4000-8000-000000000001/d5000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000099.jpg';
begin
  for fixture in select * from (values
    (0, 'image/jpeg', 0), (0, 'image/jpeg', 5000001), (0, 'image/svg+xml', 10),
    (5, 'image/jpeg', 10), (-1, 'image/jpeg', 10), (0, 'image/png', 10)
  ) as cases(position, mime, size_bytes) loop
    perform pg_temp.expect_post_failure(format(
      'insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes) values (%L, %L, %s, %L, %s)',
      'd5000000-0000-4000-8000-000000000001', base_path, fixture.position, fixture.mime, fixture.size_bytes
    ), array['23514']);
  end loop;
  perform pg_temp.expect_post_failure(format(
    'insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes) values (%L, %L, 0, %L, 10)',
    'd5000000-0000-4000-8000-000000000001', base_path, 'image/jpeg'
  ), array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
    values ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001/d5000000-0000-4000-8000-000000000002/d6000000-0000-4000-8000-000000000099.jpg', 0, 'image/jpeg', 10)
  $query$, array['23505']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
    values ('d5000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000001/d5000000-0000-4000-8000-000000000002/d6000000-0000-4000-8000-000000000099.jpg', 5, 'image/jpeg', 10)
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
    values ('d5000000-0000-4000-8000-000000000001', '../outside.jpg', 0, 'image/jpeg', 10)
  $query$, array['23514']);
  perform pg_temp.expect_post_failure($query$
    insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
    values ('d5000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000002/d5000000-0000-4000-8000-000000000001/d6000000-0000-4000-8000-000000000099.jpg', 0, 'image/jpeg', 10)
  $query$, array['23514']);
end;
$$;

do $$
declare
  fixture record;
  publication_id uuid;
begin
  for fixture in select * from (values ('image/jpeg', 'jpg'), ('image/png', 'png'), ('image/webp', 'webp')) as formats(mime, extension)
  loop
    insert into public.posts(daycare_id, author_id, type, text, recipient_mode)
    values ('d1000000-0000-4000-8000-000000000001', 'd2000000-0000-4000-8000-000000000001', 'activity', 'SPEC13 Valid format', 'children')
    returning id into publication_id;
    insert into public.post_children values (publication_id, 'd4000000-0000-4000-8000-000000000001');
    insert into public.post_photos(post_id, storage_path, position, mime_type, size_bytes)
    values (publication_id, 'd1000000-0000-4000-8000-000000000001/' || publication_id || '/' || gen_random_uuid() || '.' || fixture.extension, 0, fixture.mime, 1);
  end loop;
end;
$$;
set constraints all immediate;

insert into public.children(id, room_id, full_name, birth_date, enrolled_at, photo_consent)
values ('d4000000-0000-4000-8000-000000000006', 'd3000000-0000-4000-8000-000000000001', 'SPEC13 Later arrival', '2020-01-01', '2020-01-01', false);
do $$
begin
  assert (select count(*) from public.post_children where post_id = 'd5000000-0000-4000-8000-000000000002') = 2, 'New arrival changed historical snapshot';
end;
$$;

-- El vínculo histórico sobrevive al traslado; retirar consentimiento oculta fotos, no texto.
update public.children set room_id = 'd3000000-0000-4000-8000-000000000002', photo_consent = false
where id = 'd4000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000002', true);
do $$
begin
  assert exists (select 1 from public.posts where id = 'd5000000-0000-4000-8000-000000000002'), 'Consent withdrawal hid text';
  assert (select count(*) from public.post_photos) = 0, 'Consent withdrawal exposed photo metadata';
  assert exists (select 1 from public.post_children where post_id = 'd5000000-0000-4000-8000-000000000002'
    and child_id = 'd4000000-0000-4000-8000-000000000001'), 'Room move changed snapshot';
end;
$$;
reset role;
update public.users set role = 'parent' where id = 'd2000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$
begin
  assert (select count(*) from public.posts) = 0, 'Changed role retained post access';
end;
$$;
reset role;
update public.users set status = 'pending' where id = 'd2000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000001', true);
do $$
begin
  assert (select count(*) from public.posts) = 0, 'Pending profile retained access';
end;
$$;
reset role;

update public.children set room_id = 'd3000000-0000-4000-8000-000000000002'
where room_id = 'd3000000-0000-4000-8000-000000000001';
do $$
begin
  assert not exists (select 1 from public.children where room_id = 'd3000000-0000-4000-8000-000000000001'), 'Room cleanup fixture is not empty';
  begin
    delete from public.rooms where id = 'd3000000-0000-4000-8000-000000000001';
    raise exception 'Room deletion removed historical publications';
  exception when foreign_key_violation then null;
  end;
end;
$$;

select 'posts step 2: schema integrity, author, recipients, categories, limits, RLS and historical consent passed' as result;
rollback;
