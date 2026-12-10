create function private.post_session_user_id() returns uuid
language sql stable security invoker set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub'
  )::uuid;
$$;
revoke all on function private.post_session_user_id() from public, anon, authenticated, service_role;
grant execute on function private.post_session_user_id() to daycare_post_executor;

-- El rol interno lee la identidad verificada de la petición sin permisos sobre el esquema administrado Auth.
do $$
declare definition text; function_id regprocedure;
begin
  foreach function_id in array array[
    'private.post_command(text,uuid,jsonb)'::regprocedure,
    'private.post_feed(timestamptz,uuid)'::regprocedure,
    'private.post_storage_access(text,text,text)'::regprocedure,
    'private.validate_post_author()'::regprocedure
  ] loop
    definition := pg_get_functiondef(function_id);
    execute replace(definition, 'auth.uid()', 'private.post_session_user_id()');
  end loop;
end;
$$;
