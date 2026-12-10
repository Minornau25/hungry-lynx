create table if not exists public.employee_service_purchases (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  department text not null check (department in ('sams', 'sapd')),
  badge_number text not null check (char_length(badge_number) between 1 and 30),
  product_id text not null,
  product_name text not null check (char_length(product_name) between 1 and 160),
  quantity integer not null check (quantity between 1 and 100),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  week_start date not null check (extract(isodow from week_start) = 1),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists employee_service_purchases_week_idx
  on public.employee_service_purchases (location_id, week_start, department, created_at desc);

alter table public.employee_service_purchases enable row level security;
revoke all on public.employee_service_purchases from anon, authenticated;
grant all on public.employee_service_purchases to service_role;
