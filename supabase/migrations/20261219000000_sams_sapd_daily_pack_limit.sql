drop index if exists public.employee_service_purchases_buyer_product_week_idx;

alter table public.employee_service_purchases
  add column if not exists purchase_date date;

update public.employee_service_purchases
   set purchase_date = (created_at at time zone 'Europe/Madrid')::date
 where purchase_date is null;

alter table public.employee_service_purchases
  alter column purchase_date set not null;

with grouped_purchases as (
  select
    (array_agg(id order by created_at, id))[1] as keeper_id,
    location_id,
    purchase_date,
    department,
    upper(regexp_replace(btrim(badge_number), '[[:space:]]+', ' ', 'g')) as badge_number,
    product_id,
    max(product_name) as product_name,
    sum(quantity)::integer as quantity,
    sum(line_total)::numeric(12, 2) as line_total,
    min(created_at) as created_at
  from public.employee_service_purchases
  group by
    location_id,
    purchase_date,
    department,
    upper(regexp_replace(btrim(badge_number), '[[:space:]]+', ' ', 'g')),
    product_id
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
      partition by
        location_id,
        purchase_date,
        department,
        upper(regexp_replace(btrim(badge_number), '[[:space:]]+', ' ', 'g')),
        product_id
      order by created_at, id
    ) as row_num
  from public.employee_service_purchases
)
delete from public.employee_service_purchases as purchase
 using ranked_purchases
 where purchase.id = ranked_purchases.id
   and ranked_purchases.row_num > 1;

create unique index if not exists employee_service_purchases_buyer_product_day_idx
  on public.employee_service_purchases (
    location_id,
    purchase_date,
    department,
    badge_number,
    product_id
  );

create table if not exists public.employee_service_daily_packs (
  location_id uuid not null references public.locations(id) on delete cascade,
  purchase_date date not null,
  department text not null check (department in ('sams', 'sapd')),
  badge_number text not null check (char_length(badge_number) between 1 and 30),
  product_id text not null check (product_id in ('combo-5x5', 'combo-10x10')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (location_id, purchase_date, department, badge_number)
);

alter table public.employee_service_daily_packs enable row level security;
revoke all on public.employee_service_daily_packs from anon, authenticated;
grant all on public.employee_service_daily_packs to service_role;

insert into public.employee_service_daily_packs (
  location_id,
  purchase_date,
  department,
  badge_number,
  product_id,
  created_by
)
select distinct on (location_id, purchase_date, department, badge_number)
  location_id,
  purchase_date,
  department,
  badge_number,
  product_id,
  created_by
from public.employee_service_purchases
where purchase_date = (now() at time zone 'Europe/Madrid')::date
  and product_id in ('combo-5x5', 'combo-10x10')
order by location_id, purchase_date, department, badge_number, created_at, id
on conflict (location_id, purchase_date, department, badge_number) do nothing;

create or replace function public.release_employee_service_daily_pack()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.product_id in ('combo-5x5', 'combo-10x10') then
    delete from public.employee_service_daily_packs
     where location_id = old.location_id
       and purchase_date = old.purchase_date
       and department = old.department
       and badge_number = old.badge_number
       and product_id = old.product_id;
  end if;
  return old;
end;
$$;

drop trigger if exists employee_service_purchase_release_daily_pack
  on public.employee_service_purchases;
create trigger employee_service_purchase_release_daily_pack
after delete on public.employee_service_purchases
for each row execute function public.release_employee_service_daily_pack();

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
  madrid_today date := (now() at time zone 'Europe/Madrid')::date;
  madrid_week_start date := date_trunc('week', now() at time zone 'Europe/Madrid')::date;
  clean_badge text := upper(regexp_replace(btrim(coalesce(p_badge_number, '')), '[[:space:]]+', ' ', 'g'));
  item jsonb;
  item_product_id text;
  item_product_name text;
  item_quantity integer;
  item_unit_price numeric(10, 2);
  emergency_pack_count integer;
  emergency_pack_id text;
  inserted_count integer;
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

  select count(*)::integer, min(value->>'productId')
    into emergency_pack_count, emergency_pack_id
    from jsonb_array_elements(p_items) as purchase_items(value)
   where value->>'productId' in ('combo-5x5', 'combo-10x10');
  if emergency_pack_count > 1 then
    raise exception 'Only one emergency pack may be purchased per day';
  end if;
  if emergency_pack_count = 1 and exists (
    select 1
      from jsonb_array_elements(p_items) as purchase_items(value)
     where value->>'productId' in ('combo-5x5', 'combo-10x10')
       and coalesce(value->>'quantity', '') <> '1'
  ) then
    raise exception 'An emergency pack must have quantity one';
  end if;

  if emergency_pack_count = 1 then
    insert into public.employee_service_daily_packs (
      location_id,
      purchase_date,
      department,
      badge_number,
      product_id,
      created_by
    )
    values (
      p_location_id,
      madrid_today,
      p_department,
      clean_badge,
      emergency_pack_id,
      p_employee_id
    )
    on conflict (location_id, purchase_date, department, badge_number) do nothing;
    get diagnostics inserted_count = row_count;
    if inserted_count = 0 then
      raise exception 'Emergency pack daily limit reached';
    end if;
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
      purchase_date,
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
      madrid_today,
      madrid_week_start,
      p_employee_id
    )
    on conflict (location_id, purchase_date, department, badge_number, product_id)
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
