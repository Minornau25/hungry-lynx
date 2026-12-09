alter table public.profiles
  add column if not exists display_name text;

alter table public.employee_invitations
  add column if not exists display_name text;

create or replace function public.create_employee_invitation_with_name(
  p_code_hash text,
  p_discord_user_id text,
  p_role text,
  p_username text,
  p_expires_at timestamptz,
  p_location_name text,
  p_display_name text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  invitation_created boolean;
  clean_display_name text;
begin
  clean_display_name := regexp_replace(btrim(coalesce(p_display_name, '')), '[[:space:]]+', ' ', 'g');
  if char_length(clean_display_name) < 2
     or char_length(clean_display_name) > 80
     or clean_display_name ~ '[[:cntrl:]]' then
    raise exception 'Invalid display name';
  end if;

  invitation_created := public.create_employee_invitation(
    p_code_hash,
    p_discord_user_id,
    p_role,
    p_username,
    p_expires_at,
    p_location_name
  );

  if invitation_created then
    update public.employee_invitations
       set display_name = clean_display_name
     where code_hash = p_code_hash;
  end if;

  return invitation_created;
end;
$$;

revoke all on function public.create_employee_invitation_with_name(text, text, text, text, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.create_employee_invitation_with_name(text, text, text, text, timestamptz, text, text)
  to service_role;

drop function if exists public.register_with_invitation(text, uuid, text);
drop function if exists public.register_with_invitation(text, uuid, text, text);
create function public.register_with_invitation(
  p_code_hash text,
  p_user_id uuid,
  p_username text
)
returns table (role text, discord_user_id text, location_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  invitation public.employee_invitations%rowtype;
begin
  if p_username !~ '^[a-z0-9][a-z0-9._-]{2,23}$' then
    raise exception 'Invalid username';
  end if;
  select *
    into invitation
    from public.employee_invitations
   where code_hash = p_code_hash
   for update;

  if not found
     or invitation.location_id is null
     or char_length(invitation.display_name) > 80
     or invitation.used_at is not null
     or invitation.expires_at <= now()
     or (invitation.username is not null and invitation.username <> p_username) then
    raise exception 'Invitation is invalid, unassigned or expired';
  end if;

  insert into public.profiles (
    id,
    username,
    display_name,
    role,
    discord_user_id,
    location_id
  )
  values (
    p_user_id,
    p_username,
    coalesce(invitation.display_name, p_username),
    invitation.role,
    invitation.discord_user_id,
    invitation.location_id
  );

  update public.employee_invitations
     set used_at = now(), used_by = p_user_id
   where code_hash = p_code_hash;

  return query select invitation.role, invitation.discord_user_id, invitation.location_id;
end;
$$;

revoke all on function public.register_with_invitation(text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.register_with_invitation(text, uuid, text)
  to service_role;

create table if not exists public.employee_announcements (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  body text not null check (char_length(body) between 2 and 5000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.employee_suggestions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  body text not null check (char_length(body) between 10 and 3000),
  created_at timestamptz not null default now()
);

create table if not exists public.employee_fridge_consumptions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  consumed_on date not null,
  consumed_at timestamptz not null default now()
);

create table if not exists public.employee_fridge_settlements (
  location_id uuid not null references public.locations(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  paid_at timestamptz not null default now(),
  paid_by uuid references public.profiles(id) on delete set null,
  primary key (location_id, employee_id, week_start)
);

create table if not exists public.rasca_daily_buyers (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  buyer_date date not null,
  buyer_name text not null check (char_length(buyer_name) between 2 and 100),
  buyer_name_key text not null,
  tickets integer not null default 1 check (tickets between 1 and 10),
  updated_at timestamptz not null default now(),
  unique (location_id, buyer_date, buyer_name_key)
);

create table if not exists public.employee_time_entries (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  created_at timestamptz not null default now(),
  constraint employee_time_entries_valid_range
    check (clock_out is null or clock_out > clock_in)
);

create index if not exists employee_announcements_location_created_idx
  on public.employee_announcements (location_id, created_at desc);
create index if not exists employee_suggestions_location_created_idx
  on public.employee_suggestions (location_id, created_at desc);
create index if not exists employee_fridge_consumptions_location_day_idx
  on public.employee_fridge_consumptions (location_id, consumed_on, employee_id);
create index if not exists employee_time_entries_location_in_idx
  on public.employee_time_entries (location_id, clock_in desc);
create unique index if not exists employee_time_entries_one_open_per_employee_idx
  on public.employee_time_entries (employee_id)
  where clock_out is null;
create index if not exists rasca_daily_buyers_location_date_name_idx
  on public.rasca_daily_buyers (location_id, buyer_date, buyer_name_key);

alter table public.employee_announcements enable row level security;
alter table public.employee_suggestions enable row level security;
alter table public.employee_fridge_consumptions enable row level security;
alter table public.employee_fridge_settlements enable row level security;
alter table public.rasca_daily_buyers enable row level security;
alter table public.employee_time_entries enable row level security;

revoke all on public.employee_announcements from anon, authenticated;
revoke all on public.employee_suggestions from anon, authenticated;
revoke all on public.employee_fridge_consumptions from anon, authenticated;
revoke all on public.employee_fridge_settlements from anon, authenticated;
revoke all on public.rasca_daily_buyers from anon, authenticated;
revoke all on public.employee_time_entries from anon, authenticated;
grant all on public.employee_announcements to service_role;
grant all on public.employee_suggestions to service_role;
grant all on public.employee_fridge_consumptions to service_role;
grant all on public.employee_fridge_settlements to service_role;
grant all on public.rasca_daily_buyers to service_role;
grant all on public.employee_time_entries to service_role;

create or replace function public.record_employee_fridge_consumption(
  p_employee_id uuid,
  p_location_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  madrid_day date := (now() at time zone 'Europe/Madrid')::date;
  day_count integer;
begin
  if not exists (
    select 1 from public.profiles
     where id = p_employee_id
       and role = 'employee'
       and location_id = p_location_id
  ) then
    raise exception 'Employee is not assigned to this location';
  end if;

  perform pg_advisory_xact_lock(
    hashtext(p_employee_id::text),
    hashtext(p_location_id::text || madrid_day::text)
  );

  insert into public.employee_fridge_consumptions (location_id, employee_id, consumed_on)
  values (p_location_id, p_employee_id, madrid_day);

  select count(*)
    into day_count
    from public.employee_fridge_consumptions
   where location_id = p_location_id
     and employee_id = p_employee_id
     and consumed_on = madrid_day;

  return day_count;
end;
$$;

create or replace function public.record_rasca_buyer(
  p_employee_id uuid,
  p_location_id uuid,
  p_buyer_name text
)
returns table (buyer_id uuid, buyer_date date, tickets integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

  clean_name_key := lower(clean_name);
  perform pg_advisory_xact_lock(
    hashtext(p_location_id::text),
    hashtext(madrid_day::text || clean_name_key)
  );

  insert into public.rasca_daily_buyers (
    location_id,
    buyer_date,
    buyer_name,
    buyer_name_key
  )
  values (p_location_id, madrid_day, clean_name, clean_name_key)
  on conflict (location_id, buyer_date, buyer_name_key)
  do update set
    tickets = public.rasca_daily_buyers.tickets + 1,
    buyer_name = excluded.buyer_name,
    updated_at = now()
  where public.rasca_daily_buyers.tickets < 10
  returning * into result_row;

  if not found then
    raise exception 'Daily maximum of 10 tickets reached for this buyer';
  end if;

  return query select result_row.id, result_row.buyer_date, result_row.tickets;
end;
$$;

create or replace function public.employee_weekly_hours(p_location_id uuid)
returns table (employee_id uuid, total_seconds numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with week_bounds as (
    select
      date_trunc('week', now() at time zone 'Europe/Madrid')
        at time zone 'Europe/Madrid' as week_start,
      (date_trunc('week', now() at time zone 'Europe/Madrid') + interval '1 week')
        at time zone 'Europe/Madrid' as week_end
  )
  select
    profile.id,
    coalesce(
      sum(
        greatest(
          0,
          extract(
            epoch from (
              least(coalesce(entry.clock_out, now()), bounds.week_end)
              - greatest(entry.clock_in, bounds.week_start)
            )
          )
        )
      ),
      0
    )::numeric as total_seconds
  from public.profiles as profile
  cross join week_bounds as bounds
  left join public.employee_time_entries as entry
    on entry.employee_id = profile.id
   and entry.location_id = p_location_id
   and entry.clock_in < bounds.week_end
   and coalesce(entry.clock_out, now()) > bounds.week_start
  where profile.role = 'employee'
    and profile.location_id = p_location_id
  group by profile.id;
$$;

revoke all on function public.record_employee_fridge_consumption(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.record_rasca_buyer(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.employee_weekly_hours(uuid)
  from public, anon, authenticated;
grant execute on function public.record_employee_fridge_consumption(uuid, uuid)
  to service_role;
grant execute on function public.record_rasca_buyer(uuid, uuid, text)
  to service_role;
grant execute on function public.employee_weekly_hours(uuid)
  to service_role;
