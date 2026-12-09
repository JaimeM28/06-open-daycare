begin;
insert into public.daycares(id, name) values
  ('d1000000-0000-4000-8000-000000000001', 'SPEC12 Fictional A'),
  ('d1000000-0000-4000-8000-000000000002', 'SPEC12 Fictional B');
insert into auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
select id::uuid, email, now(), jsonb_build_object('role', role, 'daycare_id', daycare), '{"full_name":"SPEC12 Fictional Account"}'::jsonb
from (values
  ('d2000000-0000-4000-8000-000000000001', 'spec12-admin@example.invalid', 'admin', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000002', 'spec12-staff@example.invalid', 'staff', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000003', 'spec12-parent@example.invalid', 'parent', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000004', 'spec12-pending@example.invalid', 'parent', 'd1000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000005', 'spec12-other@example.invalid', 'admin', 'd1000000-0000-4000-8000-000000000002')
) as fixtures(id, email, role, daycare);
set constraints auth.on_auth_user_created immediate;
update public.users set status = 'pending' where id = 'd2000000-0000-4000-8000-000000000004';
insert into public.rooms(id, daycare_id, name) values
  ('d3000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000001', 'SPEC12 A'),
  ('d3000000-0000-4000-8000-000000000002', 'd1000000-0000-4000-8000-000000000002', 'SPEC12 B');
insert into public.children(id, room_id, full_name, birth_date, enrolled_at) values
  ('d4000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001', 'SPEC12 Fictional Child', '2020-01-01', '2020-01-01'),
  ('d4000000-0000-4000-8000-000000000002', 'd3000000-0000-4000-8000-000000000002', 'SPEC12 Other Child', '2020-01-01', '2020-01-01'),
  ('d4000000-0000-4000-8000-000000000003', 'd3000000-0000-4000-8000-000000000001', 'SPEC12 Sibling', '2020-01-01', '2020-01-01');

set local role service_role;
do $$
declare
  actor uuid := 'd2000000-0000-4000-8000-000000000001';
  parent uuid := 'd2000000-0000-4000-8000-000000000003';
  child uuid := 'd4000000-0000-4000-8000-000000000001';
  invite uuid := 'd5000000-0000-4000-8000-000000000001';
  payload jsonb := jsonb_build_object('requestId', 'd6000000-0000-4000-8000-000000000001', 'name', 'SPEC12 Parent', 'email', '  SPEC12-PARENT@example.invalid ', 'relationship', 'mother', 'hash', repeat('a', 64), 'ciphertext', repeat('x', 80));
  result jsonb;
begin
  result := public.invitation_command('create', actor, invite, child, payload);
  assert (result->>'ok')::boolean, 'Cannot create invitation';
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload);
  assert result->>'id' = invite::text, 'Creation retry was not idempotent';
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload || '{"name":"Different"}'::jsonb);
  assert result->>'code' = 'invalid', 'Request ID reused with different input';
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload || jsonb_build_object('requestId', gen_random_uuid()));
  assert result->>'code' = 'duplicate', 'Duplicate pending invitation allowed';
  result := public.invitation_command('create', 'd2000000-0000-4000-8000-000000000005', gen_random_uuid(), child, payload);
  assert result->>'code' = 'forbidden', 'Cross-daycare write allowed';
  result := public.invitation_command('create', parent, gen_random_uuid(), child, payload);
  assert result->>'code' = 'forbidden', 'Parent manages invitations';
  result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert (result->>'ok')::boolean, 'Inspection failed';
  assert not (result ? 'email' or result ? 'token_hash' or result ? 'ciphertext'), 'Inspection leaked private fields';
  result := public.invitation_command('claim', actor, invite, null, '{}');
  assert result ? 'ciphertext' and result ? 'leaseId', 'Delivery was not claimed';
  payload := result;
  result := public.invitation_command('claim', actor, invite, null, '{}');
  assert result->>'code' = 'busy', 'Concurrent delivery not blocked';
  result := public.invitation_command('finish', actor, invite, null, payload || '{"status":"accepted","providerId":"synthetic-provider"}'::jsonb);
  assert (result->>'ok')::boolean, 'Finish failed';
  result := public.invitation_command('claim', actor, invite, null, '{}');
  assert (result->>'sent')::boolean and not result ? 'ciphertext', 'Confirmed delivery was resent';
  result := public.invitation_command('prepare', null, invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert (result->>'existing')::boolean, 'Existing account not recognized';
  result := public.invitation_command('accept', 'd2000000-0000-4000-8000-000000000002', invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert result->>'code' = 'account', 'Wrong account accepted';
  result := public.invitation_command('accept', parent, invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert (result->>'ok')::boolean, 'Acceptance failed';
  result := public.invitation_command('accept', parent, invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert (result->>'ok')::boolean, 'Repeated acceptance not idempotent';
  result := public.invitation_command('prepare', null, invite, null, jsonb_build_object('hash', repeat('a', 64)));
  assert (result->>'ok')::boolean, 'Cannot recover a lost acceptance response';
  result := public.invitation_command('cancel', actor, invite, null, '{}');
  assert result->>'code' = 'accepted', 'Cancelled accepted relationship';

  payload := jsonb_build_object('requestId', gen_random_uuid(), 'name', 'SPEC12 Parent', 'email', 'spec12-parent@example.invalid', 'relationship', 'father', 'hash', repeat('b', 64), 'ciphertext', repeat('x', 80));
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload);
  assert result->>'code' = 'linked', 'Existing parent linked twice';
  invite := 'd5000000-0000-4000-8000-000000000002';
  result := public.invitation_command('create', actor, invite, 'd4000000-0000-4000-8000-000000000003', payload);
  assert (result->>'ok')::boolean, 'Sibling invitation rejected';
  result := public.invitation_command('accept', parent, invite, null, jsonb_build_object('hash', repeat('b', 64)));
  assert (result->>'ok')::boolean, 'Cannot link sibling';
  payload := payload || jsonb_build_object('requestId', gen_random_uuid(), 'email', 'spec12-pending@example.invalid');
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload);
  assert result->>'code' = 'account', 'Pending profile auto-activated';
  payload := payload || jsonb_build_object('requestId', gen_random_uuid(), 'email', 'spec12-staff@example.invalid');
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload);
  assert result->>'code' = 'account', 'Staff account reassigned';
  payload := payload || jsonb_build_object('requestId', gen_random_uuid(), 'email', 'spec12-other@example.invalid');
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload);
  assert result->>'code' = 'account', 'Other daycare account reassigned';
  payload := payload || jsonb_build_object('requestId', gen_random_uuid(), 'email', 'spec12-new@example.invalid');
  result := public.invitation_command('create', 'd2000000-0000-4000-8000-000000000002', 'd5000000-0000-4000-8000-000000000003', child, payload);
  assert (result->>'ok')::boolean, 'Staff cannot invite';
end;
$$;
reset role;

do $$
begin
  assert (select count(*) from public.parent_children where parent_id = 'd2000000-0000-4000-8000-000000000003') = 2, 'Wrong sibling links';
  assert (select count(*) from public.invitations where id = 'd5000000-0000-4000-8000-000000000001' and status = 'accepted' and accepted_by is not null) = 1, 'Acceptance not atomic';
  assert (select ciphertext is null from private.invitation_deliveries where invitation_id = 'd5000000-0000-4000-8000-000000000001'), 'Accepted email token retained';
  begin
    insert into public.parent_children(parent_id, child_id, relationship) values ('d2000000-0000-4000-8000-000000000003', 'd4000000-0000-4000-8000-000000000002', 'guardian');
    raise exception 'Cross-daycare relationship accepted';
  exception when check_violation then null;
  end;
end;
$$;

update public.invitations set expires_at = now() - interval '1 day', updated_at = now() - interval '2 minutes' where id = 'd5000000-0000-4000-8000-000000000003';
set local role service_role;
do $$
declare result jsonb; invite uuid := 'd5000000-0000-4000-8000-000000000003'; actor uuid := 'd2000000-0000-4000-8000-000000000001';
begin
  result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('b', 64)));
  assert result->>'code' = 'expired', 'Expired token valid';
  result := public.invitation_command('renew', actor, invite, null, jsonb_build_object('requestId', gen_random_uuid(), 'hash', repeat('c', 64), 'ciphertext', repeat('x', 80)));
  assert (result->>'ok')::boolean, 'Cannot renew expired invitation';
  result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('b', 64)));
  assert result->>'code' = 'invalid', 'Old token survived renewal';
  result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('c', 64)));
  assert (result->>'ok')::boolean, 'New token invalid';
  result := public.invitation_command('renew', actor, invite, null, jsonb_build_object('requestId', gen_random_uuid(), 'hash', repeat('d', 64), 'ciphertext', repeat('x', 80)));
  assert result->>'code' = 'cooldown', 'Renewal cooldown missing';
  result := public.invitation_command('cancel', actor, invite, null, '{}');
  assert (result->>'ok')::boolean, 'Cancellation failed';
  result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('c', 64)));
  assert result->>'code' = 'cancelled', 'Cancelled token valid';
  for attempt in 1..61 loop
    result := public.invitation_command('inspect', null, invite, null, jsonb_build_object('hash', repeat('e', 64)));
  end loop;
  assert result->>'code' = 'rate', 'Acceptance rate limit missing';
end;
$$;
reset role;

set local role authenticated;
do $$
declare fixture record; family jsonb;
begin
  for fixture in select * from (values
    ('d2000000-0000-4000-8000-000000000001', 3), ('d2000000-0000-4000-8000-000000000002', 3),
    ('d2000000-0000-4000-8000-000000000003', 0), ('d2000000-0000-4000-8000-000000000004', 0),
    ('d2000000-0000-4000-8000-000000000005', 0)
  ) as cases(id, visible)
  loop
    perform set_config('request.jwt.claim.sub', fixture.id, true);
    assert (select count(*) from public.invitations where full_name = 'SPEC12 Parent') = fixture.visible, 'Wrong invitation visibility';
    if fixture.visible > 0 then
      family := public.child_family('d4000000-0000-4000-8000-000000000001');
      assert jsonb_array_length(family->'parents') = 1, 'Linked family missing';
    else
      begin
        perform public.child_family('d4000000-0000-4000-8000-000000000001');
        raise exception 'Unauthorized family read';
      exception when insufficient_privilege then null;
      end;
    end if;
  end loop;
  begin
    perform token_hash from public.invitations;
    raise exception 'Token hash readable';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.invitation_command('inspect', null, null, null, '{}');
    raise exception 'Client called privileged command';
  exception when insufficient_privilege then null;
  end;
  assert not has_table_privilege('authenticated', 'public.parent_children', 'INSERT'), 'Can forge relationships';
  assert not has_table_privilege('authenticated', 'public.invitations', 'UPDATE'), 'Can change invitation state';
  assert not has_table_privilege('service_role', 'private.invitation_deliveries', 'SELECT'), 'Service has broad delivery reads';
  assert not has_function_privilege('anon', 'public.invitation_command(text,uuid,uuid,uuid,jsonb)', 'EXECUTE'), 'Public privileged command';
  assert not has_function_privilege('anon', 'public.child_family(uuid)', 'EXECUTE'), 'Anonymous family function';
end;
$$;
reset role;

-- Los límites se prueban sobre comandos válidos, sin enviar correos y con rollback final.
delete from private.invitation_limits where key in (
  'actor:d2000000-0000-4000-8000-000000000001', 'token:' || repeat('a', 64)
);
set local role service_role;
do $$
declare
  actor uuid := 'd2000000-0000-4000-8000-000000000001';
  parent uuid := 'd2000000-0000-4000-8000-000000000003';
  child uuid := 'd4000000-0000-4000-8000-000000000001';
  invite uuid := 'd5000000-0000-4000-8000-000000000004';
  payload jsonb := jsonb_build_object('requestId', gen_random_uuid(), 'name', 'SPEC12 Rate Fixture', 'email', 'spec12-rate@example.invalid', 'relationship', 'guardian', 'hash', repeat('f', 64), 'ciphertext', repeat('x', 80));
  result jsonb;
begin
  for attempt in 1..60 loop
    result := public.invitation_command('create', actor, invite, child, payload);
    assert (result->>'ok')::boolean, 'Creation blocked before command limit';
  end loop;
  result := public.invitation_command('create', actor, gen_random_uuid(), child, payload || jsonb_build_object('requestId', gen_random_uuid(), 'email', 'spec12-blocked@example.invalid'));
  assert result->>'code' = 'rate', 'Creation command 61 was not blocked';
  for attempt in 1..60 loop
    result := public.invitation_command('accept', parent, 'd5000000-0000-4000-8000-000000000001', null, jsonb_build_object('hash', repeat('a', 64)));
    assert (result->>'ok')::boolean, 'Acceptance blocked before command limit';
  end loop;
  result := public.invitation_command('accept', parent, 'd5000000-0000-4000-8000-000000000001', null, jsonb_build_object('hash', repeat('a', 64)));
  assert result->>'code' = 'rate', 'Acceptance command 61 was not blocked';
end;
$$;
reset role;
do $$ begin
  assert not exists(select 1 from public.invitations where email = 'spec12-blocked@example.invalid'), 'Rate-limited creation wrote data';
  assert (select count(*) from public.parent_children where parent_id = 'd2000000-0000-4000-8000-000000000003') = 2, 'Rate test duplicated relationships';
end; $$;
update private.invitation_limits set hits = 59 where key = 'actor:d2000000-0000-4000-8000-000000000001';
update public.invitations set updated_at = now() - interval '2 minutes' where id = 'd5000000-0000-4000-8000-000000000004';
set local role service_role;
do $$
declare result jsonb;
begin
  result := public.invitation_command('renew', 'd2000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000004', null,
    jsonb_build_object('requestId', gen_random_uuid(), 'hash', repeat('d', 64), 'ciphertext', repeat('x', 80)));
  assert (result->>'ok')::boolean, 'Renewal command 60 was blocked';
end;
$$;
reset role;
update public.invitations set updated_at = now() - interval '2 minutes' where id = 'd5000000-0000-4000-8000-000000000004';
set local role service_role;
do $$
declare result jsonb;
begin
  result := public.invitation_command('renew', 'd2000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000004', null,
    jsonb_build_object('requestId', gen_random_uuid(), 'hash', repeat('f', 64), 'ciphertext', repeat('x', 80)));
  assert result->>'code' = 'rate', 'Renewal command 61 was not blocked';
end;
$$;
reset role;
do $$ begin
  assert (select token_version = 2 and token_hash = repeat('d', 64) from public.invitations where id = 'd5000000-0000-4000-8000-000000000004'), 'Blocked renewal changed the token';
end; $$;
update private.invitation_limits set window_start = now() - interval '2 hours' where key = 'actor:d2000000-0000-4000-8000-000000000001';
set local role service_role;
do $$ declare result jsonb; begin
  result := public.invitation_command('renew', 'd2000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000004', null,
    jsonb_build_object('requestId', gen_random_uuid(), 'hash', repeat('f', 64), 'ciphertext', repeat('x', 80)));
  assert (result->>'ok')::boolean, 'Rate window did not reset';
end; $$;
reset role;

update public.users set role = 'parent' where id = 'd2000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd2000000-0000-4000-8000-000000000002', true);
do $$ begin assert (select count(*) from public.invitations) = 0, 'Role change retained access'; end; $$;
reset role;
update public.users set status = 'pending' where id = 'd2000000-0000-4000-8000-000000000001';
set local role service_role;
do $$ declare result jsonb; begin
  result := public.invitation_command('cancel', 'd2000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000003', null, '{}');
  assert result->>'code' = 'forbidden', 'Status change retained write access';
end; $$;
reset role;
select 'invitations: isolation, account compatibility, lifecycle, idempotency, leases, sibling links, privacy and rate limits passed' as result;
rollback;
