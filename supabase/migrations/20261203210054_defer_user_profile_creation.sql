create or replace function private.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  auth_user auth.users%rowtype;
begin
  -- Auth asigna app_metadata después del INSERT, dentro de la misma transacción.
  select * into auth_user from auth.users where id = new.id;
  if not found then
    return null;
  end if;

  if jsonb_typeof(auth_user.raw_app_meta_data -> 'role') is distinct from 'string'
    or jsonb_typeof(auth_user.raw_app_meta_data -> 'daycare_id') is distinct from 'string'
    or jsonb_typeof(auth_user.raw_user_meta_data -> 'full_name') is distinct from 'string'
  then
    raise exception using
      errcode = '23514',
      message = 'User profile requires trusted role, daycare_id and a full_name string';
  end if;

  insert into public.users (id, daycare_id, role, full_name)
  values (
    auth_user.id,
    (auth_user.raw_app_meta_data ->> 'daycare_id')::uuid,
    (auth_user.raw_app_meta_data ->> 'role')::public.user_role,
    regexp_replace(auth_user.raw_user_meta_data ->> 'full_name', '^[[:space:]]+|[[:space:]]+$', '', 'g')
  );

  return null;
end;
$$;

revoke all on function private.create_user_profile() from public, anon, authenticated, service_role;

drop trigger on_auth_user_created on auth.users;
create constraint trigger on_auth_user_created
  after insert on auth.users
  deferrable initially deferred
  for each row execute function private.create_user_profile();
