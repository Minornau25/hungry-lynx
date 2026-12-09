create table if not exists public.portal_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  resource text not null,
  record_id text,
  changes jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists portal_admin_audit_log_created_idx
  on public.portal_admin_audit_log (created_at desc);

create table if not exists public.employee_portal_settings (
  key text primary key check (key = 'main'),
  clock_in_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

alter table public.employee_invitations
  add column if not exists admin_id uuid not null default gen_random_uuid();

alter table public.profiles
  add column if not exists portal_access_enabled boolean not null default true;

create unique index if not exists employee_invitations_admin_id_idx
  on public.employee_invitations (admin_id);

create table if not exists public.website_content (
  key text primary key check (key ~ '^[a-z][a-z0-9_-]{1,60}$'),
  value jsonb not null default '[]'::jsonb check (jsonb_typeof(value) = 'array'),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

insert into public.employee_portal_settings (key, clock_in_enabled)
values ('main', true)
on conflict (key) do nothing;

alter table public.portal_admin_audit_log enable row level security;
alter table public.employee_portal_settings enable row level security;
alter table public.website_content enable row level security;

drop policy if exists "Public can read website content" on public.website_content;
create policy "Public can read website content"
  on public.website_content for select
  to anon, authenticated
  using (true);

revoke all on public.portal_admin_audit_log from anon, authenticated;
revoke all on public.employee_portal_settings from anon, authenticated;
revoke insert, update, delete on public.website_content from anon, authenticated;
grant select on public.website_content to anon, authenticated;
grant all on public.portal_admin_audit_log to service_role;
grant all on public.employee_portal_settings to service_role;
grant all on public.website_content to service_role;
