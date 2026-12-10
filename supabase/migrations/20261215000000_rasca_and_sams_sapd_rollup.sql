create or replace function public.record_rasca_buyer(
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

alter table public.employee_service_purchases
  add column if not exists line_total numeric(12, 2);

update public.employee_service_purchases
   set line_total = round(unit_price * quantity, 2)
 where line_total is null;

alter table public.employee_service_purchases
  alter column line_total set not null;

alter table public.employee_service_purchases
  drop constraint if exists employee_service_purchases_quantity_check;
alter table public.employee_service_purchases
  add constraint employee_service_purchases_quantity_check check (quantity > 0);
alter table public.employee_service_purchases
  add constraint employee_service_purchases_line_total_check check (line_total >= 0);

with grouped_purchases as (
  select
    (array_agg(id order by created_at, id))[1] as keeper_id,
    location_id,
    week_start,
    department,
    upper(btrim(badge_number)) as badge_number,
    product_id,
    max(product_name) as product_name,
    sum(quantity)::integer as quantity,
    sum(line_total)::numeric(12, 2) as line_total,
    min(created_at) as created_at
  from public.employee_service_purchases
  group by location_id, week_start, department, upper(btrim(badge_number)), product_id
)
update public.employee_service_purchases as purchase
   set badge_number = grouped_purchases.badge_number,
       product_name = grouped_purchases.product_name,
       quantity = grouped_purchases.quantity,
       line_total = grouped_purchases.line_total,
       unit_price = round(grouped_purchases.line_total / grouped_purchases.quantity, 2),
       created_at = grouped_purchases.created_at
  from grouped_purchases
 where purchase.id = grouped_purchases.keeper_id;

with ranked_purchases as (
  select
    id,
    row_number() over (
      partition by location_id, week_start, department, upper(btrim(badge_number)), product_id
      order by created_at, id
    ) as row_num
  from public.employee_service_purchases
)
delete from public.employee_service_purchases as purchase
 using ranked_purchases
 where purchase.id = ranked_purchases.id
   and ranked_purchases.row_num > 1;

create unique index if not exists employee_service_purchases_buyer_product_week_idx
  on public.employee_service_purchases (
    location_id,
    week_start,
    department,
    badge_number,
    product_id
  );

create or replace function public.record_employee_service_purchase_batch(
  p_employee_id uuid,
  p_location_id uuid,
  p_department text,
  p_badge_number text,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  madrid_week_start date := date_trunc('week', now() at time zone 'Europe/Madrid')::date;
  clean_badge text := upper(regexp_replace(btrim(coalesce(p_badge_number, '')), '[[:space:]]+', ' ', 'g'));
  item jsonb;
  item_product_id text;
  item_product_name text;
  item_quantity integer;
  item_unit_price numeric(10, 2);
  item_count integer := 0;
begin
  if not exists (
    select 1 from public.profiles
     where id = p_employee_id
       and role = 'employee'
       and location_id = p_location_id
  ) then
    raise exception 'Employee is not assigned to this location';
  end if;
  if p_department is null or p_department not in ('sams', 'sapd') then
    raise exception 'Invalid service department';
  end if;
  if char_length(clean_badge) < 1 or char_length(clean_badge) > 30 then
    raise exception 'Badge number must contain 1 to 30 characters';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Invalid purchase item list';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then
    raise exception 'Invalid purchase item list';
  end if;

  for item in
    select value from jsonb_array_elements(p_items) as purchase_items(value)
  loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Invalid purchase item';
    end if;
    item_product_id := item->>'productId';
    item_product_name := regexp_replace(btrim(coalesce(item->>'productName', '')), '[[:space:]]+', ' ', 'g');

    if coalesce(item->>'quantity', '') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Invalid purchase quantity';
    end if;
    item_quantity := (item->>'quantity')::integer;
    if item_quantity > 100 then
      raise exception 'Purchase quantity exceeds the maximum';
    end if;
    if coalesce(item->>'unitPrice', '') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Invalid purchase price';
    end if;
    item_unit_price := (item->>'unitPrice')::numeric;
    if item_unit_price < 0
       or item_product_id is null
       or char_length(item_product_id) < 1
       or char_length(item_product_name) < 1
       or char_length(item_product_name) > 160 then
      raise exception 'Invalid purchase item details';
    end if;

    insert into public.employee_service_purchases as existing_purchase (
      location_id,
      department,
      badge_number,
      product_id,
      product_name,
      quantity,
      unit_price,
      line_total,
      week_start,
      created_by
    )
    values (
      p_location_id,
      p_department,
      clean_badge,
      item_product_id,
      item_product_name,
      item_quantity,
      item_unit_price,
      round(item_unit_price * item_quantity, 2),
      madrid_week_start,
      p_employee_id
    )
    on conflict (location_id, week_start, department, badge_number, product_id)
    do update set
      product_name = excluded.product_name,
      quantity = existing_purchase.quantity + excluded.quantity,
      line_total = existing_purchase.line_total + excluded.line_total,
      unit_price = round(
        (existing_purchase.line_total + excluded.line_total) /
        (existing_purchase.quantity + excluded.quantity),
        2
      ),
      created_by = excluded.created_by,
      created_at = now();

    item_count := item_count + 1;
  end loop;

  return item_count;
end;
$$;

revoke all on function public.record_employee_service_purchase_batch(uuid, uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_employee_service_purchase_batch(uuid, uuid, text, text, jsonb)
  to service_role;

notify pgrst, 'reload schema';
