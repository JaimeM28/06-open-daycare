begin;

insert into public.daycares(id, name) values
  ('e1000000-0000-4000-8000-000000000001', 'SPEC13 Operations A'),
  ('e1000000-0000-4000-8000-000000000002', 'SPEC13 Operations B');
insert into auth.users(id, raw_app_meta_data, raw_user_meta_data)
select id::uuid, jsonb_build_object('role', role, 'daycare_id', daycare), jsonb_build_object('full_name', name)
from (values
  ('e2000000-0000-4000-8000-000000000001', 'admin', 'e1000000-0000-4000-8000-000000000001', 'SPEC13 Admin'),
  ('e2000000-0000-4000-8000-000000000002', 'staff', 'e1000000-0000-4000-8000-000000000001', 'SPEC13 Staff'),
  ('e2000000-0000-4000-8000-000000000003', 'parent', 'e1000000-0000-4000-8000-000000000001', 'SPEC13 Parent'),
  ('e2000000-0000-4000-8000-000000000004', 'admin', 'e1000000-0000-4000-8000-000000000002', 'SPEC13 Other')
) as fixtures(id, role, daycare, name);
set constraints auth.on_auth_user_created immediate;
insert into public.rooms(id, daycare_id, name) values
  ('e3000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000001', 'SPEC13 Room'),
  ('e3000000-0000-4000-8000-000000000002', 'e1000000-0000-4000-8000-000000000001', 'SPEC13 Other room'),
  ('e3000000-0000-4000-8000-000000000003', 'e1000000-0000-4000-8000-000000000002', 'SPEC13 Foreign room');
insert into public.children(id, room_id, full_name, birth_date, enrolled_at, photo_consent) values
  ('e4000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000001', 'SPEC13 Recipient', '2020-01-01', '2020-01-01', true),
  ('e4000000-0000-4000-8000-000000000002', 'e3000000-0000-4000-8000-000000000002', 'SPEC13 No consent', '2020-01-01', '2020-01-01', false),
  ('e4000000-0000-4000-8000-000000000003', 'e3000000-0000-4000-8000-000000000003', 'SPEC13 Foreign child', '2020-01-01', '2020-01-01', true);
set local role service_role;
select public.configure_post_storage_key(encode(sha256(convert_to(repeat('f', 64), 'UTF8')), 'hex'));
reset role;

create function pg_temp.post_payload(p_child uuid, p_photos boolean default false) returns jsonb
language sql as $$ select jsonb_build_object('mode', 'children', 'roomId', null, 'childIds', jsonb_build_array(p_child),
  'text', 'SPEC13 Operation', 'type', 'activity', 'photos', case when p_photos then
    jsonb_build_array(jsonb_build_object('mimeType', 'image/png', 'sourceHash', repeat('a', 64))) else '[]'::jsonb end); $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000002', true);
do $$
declare result jsonb; payload jsonb := pg_temp.post_payload('e4000000-0000-4000-8000-000000000001');
begin
  result := public.post_command('prepare', 'e5000000-0000-4000-8000-000000000001', payload);
  assert (result->>'ok')::boolean, 'Staff cannot prepare text';
  result := public.post_command('prepare', 'e5000000-0000-4000-8000-000000000001', payload);
  assert (result->>'ok')::boolean, 'Prepare is not idempotent';
  result := public.post_command('prepare', 'e5000000-0000-4000-8000-000000000001', payload || '{"text":"Changed"}');
  assert result->>'code' = 'invalid', 'Payload changed on retry';
  result := public.post_command('publish', 'e5000000-0000-4000-8000-000000000001');
  assert (result->>'published')::boolean, 'Staff cannot publish text';
  result := public.post_command('publish', 'e5000000-0000-4000-8000-000000000001');
  assert (result->>'published')::boolean, 'Publish retry not idempotent';
  assert (select count(*) from public.posts) = 1, 'Publish retry duplicated post';
  result := public.post_command('abort', 'e5000000-0000-4000-8000-000000000001');
  assert (result->>'published')::boolean, 'Abort removed a confirmed post';
  result := public.post_command('prepare', gen_random_uuid(), pg_temp.post_payload('e4000000-0000-4000-8000-000000000003'));
  assert result->>'code' = 'recipients', 'Foreign recipient allowed';
  result := public.post_command('prepare', gen_random_uuid(), payload || jsonb_build_object('text', repeat('x', 3001)));
  assert result->>'code' = 'invalid', 'Long text accepted';
  result := public.post_command('prepare', gen_random_uuid(), pg_temp.post_payload('e4000000-0000-4000-8000-000000000001', true));
  assert result->>'code' = 'configuration', 'Browser can prepare photos without server header';
  perform set_config('request.headers', jsonb_build_object('x-post-storage-key', repeat('f', 64))::text, true);
  result := public.post_command('prepare', gen_random_uuid(), pg_temp.post_payload('e4000000-0000-4000-8000-000000000002', true));
  assert result->>'code' = 'consent', 'Photo without consent accepted';
end;
$$;

do $$
declare result jsonb; slot uuid; upload jsonb; operation_id uuid := 'e5000000-0000-4000-8000-000000000002';
begin
  result := public.post_command('prepare', operation_id, pg_temp.post_payload('e4000000-0000-4000-8000-000000000001', true));
  assert (result->>'ok')::boolean, 'Cannot prepare photo';
  slot := (result->'uploads'->0->>'id')::uuid;
  result := public.post_command('publish', operation_id);
  assert result->>'code' = 'upload', 'Incomplete photo published';
  upload := public.post_command('upload', operation_id, jsonb_build_object('uploadId', slot));
  assert upload->>'sourceHash' = repeat('a', 64), 'Source fingerprint missing';
  perform set_config('request.headers', '{}', true);
  result := public.post_command('verify', operation_id, jsonb_build_object('uploadId', slot, 'size', 5));
  assert result->>'code' = 'forbidden', 'Client can attest images';
  begin
    insert into storage.objects(bucket_id, name, metadata) values ('post-photos', upload->>'path', '{"size":5,"mimetype":"image/png"}');
    raise exception 'Browser wrote directly to Storage';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.headers', jsonb_build_object('x-post-storage-key', repeat('f', 64))::text, true);
  insert into storage.objects(bucket_id, name, metadata) values ('post-photos', upload->>'path', '{"size":5,"mimetype":"image/png"}');
  result := public.post_command('verify', operation_id, jsonb_build_object('uploadId', slot, 'size', 6));
  assert result->>'code' = 'upload', 'Incorrect stored size accepted';
  result := public.post_command('verify', operation_id, jsonb_build_object('uploadId', slot, 'size', 5));
  assert (result->>'ok')::boolean, 'Server cannot attest stored object';
  result := public.post_command('publish', operation_id);
  assert (result->>'published')::boolean, 'Cannot publish complete photo';
  assert (select count(*) from storage.objects) = 1, 'Server cannot read own consented image';
  perform set_config('request.headers', '{}', true);
  assert (select count(*) from storage.objects) = 0, 'Browser can read or sign object without server key';
  perform set_config('request.headers', jsonb_build_object('x-post-storage-key', repeat('f', 64))::text, true);
  update storage.objects set metadata = '{"size":1}' where name = upload->>'path';
  assert not found, 'Published image can be replaced';
  delete from storage.objects where name = upload->>'path';
  assert not found, 'Published image can be deleted';
end;
$$;

-- La sala se resuelve al confirmar, no al abrir ni preparar el formulario.
do $$
declare result jsonb;
begin
  result := public.post_command('prepare', 'e5000000-0000-4000-8000-000000000003',
    pg_temp.post_payload('e4000000-0000-4000-8000-000000000001') || jsonb_build_object('mode', 'room', 'roomId', 'e3000000-0000-4000-8000-000000000001', 'childIds', '[]'::jsonb));
  assert (result->>'ok')::boolean, 'Cannot prepare room';
end;
$$;
reset role;
insert into public.children(id, room_id, full_name, birth_date, enrolled_at, photo_consent)
values ('e4000000-0000-4000-8000-000000000004', 'e3000000-0000-4000-8000-000000000001', 'SPEC13 Joined before publish', '2020-01-01', '2020-01-01', true);
set local role authenticated;
do $$
declare result jsonb;
begin
  result := public.post_command('publish', 'e5000000-0000-4000-8000-000000000003');
  assert (result->>'published')::boolean, 'Room publish failed';
  assert (select count(*) from public.post_children where post_id = 'e5000000-0000-4000-8000-000000000003') = 2, 'Room snapshot was taken too early';
end;
$$;

do $$
declare result jsonb; slot uuid; upload jsonb; operation_id uuid := 'e5000000-0000-4000-8000-000000000004';
begin
  result := public.post_command('prepare', operation_id, pg_temp.post_payload('e4000000-0000-4000-8000-000000000001', true));
  slot := (result->'uploads'->0->>'id')::uuid;
  upload := public.post_command('upload', operation_id, jsonb_build_object('uploadId', slot));
  insert into storage.objects(bucket_id, name, metadata) values ('post-photos', upload->>'path', '{"size":5,"mimetype":"image/png"}');
  result := public.post_command('abort', operation_id);
  assert (result->>'abandoned')::boolean, 'Cannot abandon pending operation';
  result := public.post_command('cleanup', null);
  assert result->'paths' @> jsonb_build_array(upload->>'path'), 'Cleanup lost abandoned object';
  assert not (result->'paths' @> (select jsonb_build_array(storage_path) from public.post_photos limit 1)), 'Cleanup includes published object';
  delete from storage.objects where name = upload->>'path';
  assert found, 'Server cannot remove abandoned object';
  result := public.post_command('publish', operation_id);
  assert result->>'code' = 'closed', 'Abandoned operation published';
end;
$$;

-- Comprobar cursor con empates exactos de fecha y proyección acotada del autor.
do $$
declare result jsonb; operation_id uuid;
begin
  for counter in 1..22 loop
    operation_id := gen_random_uuid();
    result := public.post_command('prepare', operation_id, pg_temp.post_payload('e4000000-0000-4000-8000-000000000001'));
    assert (result->>'ok')::boolean;
    result := public.post_command('publish', operation_id);
    assert (result->>'published')::boolean;
  end loop;
end;
$$;
reset role;
update public.posts set created_at = '2026-01-01' where daycare_id = 'e1000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000001', true);
do $$
declare first_page jsonb; second_page jsonb;
begin
  assert (select count(*) from public.users) = 1, 'Author projection opened user directory';
  first_page := public.post_feed();
  assert jsonb_array_length(first_page->'items') = 20, 'Wrong first page size';
  assert first_page->'items'->0->>'authorName' = 'SPEC13 Staff', 'Cannot read permitted post author';
  second_page := public.post_feed((first_page->'nextCursor'->>'createdAt')::timestamptz, (first_page->'nextCursor'->>'id')::uuid);
  assert jsonb_array_length(second_page->'items') = 5, 'Tie cursor skipped posts';
  assert second_page->'nextCursor' = 'null'::jsonb, 'Extra cursor';
  assert not exists (select 1 from jsonb_array_elements(first_page->'items') a
    join jsonb_array_elements(second_page->'items') b on a->>'id' = b->>'id'), 'Cursor duplicated posts';
  assert not (first_page->'items'->0 ? 'storage_path'), 'Feed exposed storage path';
end;
$$;

reset role;
update public.children set room_id = 'e3000000-0000-4000-8000-000000000002', photo_consent = false
where id = 'e4000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.headers', jsonb_build_object('x-post-storage-key', repeat('f', 64))::text, true);
do $$
begin
  assert (select count(*) from storage.objects) = 0, 'Consent withdrawal did not revoke Storage access';
  assert exists (select 1 from public.posts where id = 'e5000000-0000-4000-8000-000000000002'), 'Photo revocation removed text';
end;
$$;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000003', true);
do $$
declare result jsonb;
begin
  result := public.post_command('prepare', gen_random_uuid(), pg_temp.post_payload('e4000000-0000-4000-8000-000000000001'));
  assert result->>'code' = 'forbidden', 'Parent can publish';
  begin perform public.post_feed(); raise exception 'Parent can read feed'; exception when insufficient_privilege then null; end;
end;
$$;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000004', true);
do $$
declare result jsonb;
begin
  result := public.post_command('publish', 'e5000000-0000-4000-8000-000000000001');
  assert result->>'code' = 'forbidden', 'Foreign actor can replay operation';
  assert jsonb_array_length(public.post_feed()->'items') = 0, 'Foreign feed leak';
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e2000000-0000-4000-8000-000000000002', true);
do $$
declare result jsonb;
begin
  result := public.post_command('prepare', 'e5000000-0000-4000-8000-000000000005', pg_temp.post_payload('e4000000-0000-4000-8000-000000000002'));
  assert (result->>'ok')::boolean, 'Text-only pending operation requires consent';
  result := public.post_command('abort', 'e5000000-0000-4000-8000-000000000099');
  assert (result->>'abandoned')::boolean, 'Missing operation cannot be recovered safely';
end;
$$;
reset role;
set local role service_role;
do $$
begin
  begin
    perform public.configure_post_storage_key(repeat('a', 64));
    assert false, 'Key rotated while operations were pending';
  exception when raise_exception then
    assert sqlerrm = 'Cannot rotate storage key while uploads are pending', 'Unexpected configuration error';
  end;
end;
$$;
reset role;

do $$
begin
  assert not has_table_privilege('authenticated', 'private.post_storage_settings', 'SELECT'), 'Storage key hash exposed';
  assert not has_function_privilege('authenticated', 'public.configure_post_storage_key(text)', 'EXECUTE'), 'Client can rotate key';
  assert not has_function_privilege('authenticated', 'public.post_cleanup_candidates()', 'EXECUTE'), 'Client can run global cleanup';
  assert not exists (select 1 from pg_auth_members m join pg_roles r on r.oid = m.roleid
    join pg_roles member on member.oid = m.member where r.rolname = 'daycare_post_executor' and member.rolname <> 'postgres'), 'Client inherits internal role';
end;
$$;
select 'post operations: atomic publication, idempotency, server-only storage, consent, cleanup, cursor and author projection passed' as result;
rollback;
