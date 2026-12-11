alter table public.employee_announcements
  add column if not exists requires_acknowledgement boolean not null default false;

create table if not exists public.employee_announcement_reads (
  announcement_id uuid not null references public.employee_announcements(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, employee_id)
);

create index if not exists employee_announcement_reads_employee_idx
  on public.employee_announcement_reads (employee_id, announcement_id);

alter table public.employee_announcement_reads enable row level security;

revoke all on public.employee_announcement_reads from anon, authenticated;
grant all on public.employee_announcement_reads to service_role;
