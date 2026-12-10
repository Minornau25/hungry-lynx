drop function if exists public.record_rasca_buyer(uuid, uuid, text);
drop function if exists public.record_rasca_buyer(uuid, uuid, text, integer);

create function public.record_rasca_buyer(
  p_employee_id uuid,
  p_location_id uuid,
  p_buyer_name text,
  p_tickets integer
)
returns table (buyer_id uuid, buyer_date date, tickets integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  madrid_day date := (now() at time zone 'Europe/Madrid')::date;
  clean_name text := regexp_replace(btrim(coalesce(p_buyer_name, '')), '[[:space:]]+', ' ', 'g');
  clean_name_key text;
  result_row public.rasca_daily_buyers%rowtype;
begin
  if not exists (
    select 1 from public.profiles
     where id = p_employee_id
       and role = 'employee'
       and location_id = p_location_id
  ) then
    raise exception 'Employee is not assigned to this location';
  end if;
  if char_length(clean_name) < 2 or char_length(clean_name) > 100 then
    raise exception 'Buyer name must contain 2 to 100 characters';
  end if;
  if p_tickets is null or p_tickets < 1 or p_tickets > 10 then
    raise exception 'Ticket quantity must be between 1 and 10';
  end if;

  clean_name_key := lower(clean_name);
  perform pg_advisory_xact_lock(
    hashtext(p_location_id::text),
    hashtext(madrid_day::text || clean_name_key)
  );

  insert into public.rasca_daily_buyers (
    location_id,
    buyer_date,
    buyer_name,
    buyer_name_key,
    tickets
  )
  values (p_location_id, madrid_day, clean_name, clean_name_key, p_tickets)
  on conflict (location_id, buyer_date, buyer_name_key)
  do update set
    tickets = public.rasca_daily_buyers.tickets + excluded.tickets,
    buyer_name = excluded.buyer_name,
    updated_at = now()
  where public.rasca_daily_buyers.tickets + excluded.tickets <= 10
  returning * into result_row;

  if not found then
    raise exception 'Daily maximum of 10 tickets reached for this buyer';
  end if;

  return query select result_row.id, result_row.buyer_date, result_row.tickets;
end;
$$;

create function public.record_rasca_buyer(
  p_employee_id uuid,
  p_location_id uuid,
  p_buyer_name text
)
returns table (buyer_id uuid, buyer_date date, tickets integer)
language sql
security definer
set search_path = public, pg_temp
as $$
  select *
    from public.record_rasca_buyer(p_employee_id, p_location_id, p_buyer_name, 1);
$$;

revoke all on function public.record_rasca_buyer(uuid, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_rasca_buyer(uuid, uuid, text, integer)
  to service_role;
revoke all on function public.record_rasca_buyer(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.record_rasca_buyer(uuid, uuid, text)
  to service_role;

notify pgrst, 'reload schema';
