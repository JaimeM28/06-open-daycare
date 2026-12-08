do $$
declare
  target_daycare_id uuid;
begin
  select id into strict target_daycare_id
  from public.daycares where name = 'Guardería Soles';

  insert into public.rooms (daycare_id, name)
  select target_daycare_id, 'Soles'
  where not exists (
    select 1 from public.rooms
    where daycare_id = target_daycare_id and name = 'Soles'
  );
end;
$$;
