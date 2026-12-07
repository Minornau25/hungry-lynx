create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  role text not null check (role in ('employee', 'collaborator')),
  discord_user_id text not null unique check (discord_user_id ~ '^[0-9]{17,20}$'),
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9][a-z0-9._-]{2,23}$')
);

create table if not exists public.employee_invitations (
  code_hash text primary key check (code_hash ~ '^[a-f0-9]{64}$'),
  discord_user_id text not null check (discord_user_id ~ '^[0-9]{17,20}$'),
  role text not null check (role in ('employee', 'collaborator')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid unique references auth.users (id) on delete set null
);

create table if not exists public.auth_rate_limit_events (
  id bigint generated always as identity primary key,
  key_hash text not null,
  action text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.auth_audit_events (
  id bigint generated always as identity primary key,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists auth_rate_limit_events_key_action_created_idx
  on public.auth_rate_limit_events (key_hash, action, created_at desc);

alter table public.profiles enable row level security;
alter table public.employee_invitations enable row level security;
alter table public.auth_rate_limit_events enable row level security;
alter table public.auth_audit_events enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant all on public.employee_invitations to service_role;
grant all on public.auth_rate_limit_events to service_role;
grant all on public.auth_audit_events to service_role;

create or replace function public.is_invitation_available(p_code_hash text)
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.employee_invitations
     where code_hash = p_code_hash
       and used_at is null
       and expires_at > now()
  );
$$;

create or replace function public.register_with_invitation(
  p_code_hash text,
  p_user_id uuid,
  p_username text
)
returns table (role text, discord_user_id text)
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

  if not found or invitation.used_at is not null or invitation.expires_at <= now() then
    raise exception 'Invitation is invalid or expired';
  end if;

  insert into public.profiles (id, username, role, discord_user_id)
  values (p_user_id, p_username, invitation.role, invitation.discord_user_id);

  update public.employee_invitations
     set used_at = now(), used_by = p_user_id
   where code_hash = p_code_hash;

  return query select invitation.role, invitation.discord_user_id;
end;
$$;

create or replace function public.consume_auth_rate_limit(
  p_key_hash text,
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit parameters';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_key_hash), hashtext(p_action));
  delete from public.auth_rate_limit_events
   where created_at < now() - interval '24 hours';

  select count(*)
    into current_count
    from public.auth_rate_limit_events
   where key_hash = p_key_hash
     and action = p_action
     and created_at > now() - make_interval(secs => p_window_seconds);

  if current_count >= p_limit then
    return false;
  end if;

  insert into public.auth_rate_limit_events (key_hash, action)
  values (p_key_hash, p_action);

  return true;
end;
$$;

revoke all on function public.register_with_invitation(text, uuid, text) from public, anon, authenticated;
revoke all on function public.is_invitation_available(text) from public, anon, authenticated;
revoke all on function public.consume_auth_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.register_with_invitation(text, uuid, text) to service_role;
grant execute on function public.is_invitation_available(text) to service_role;
grant execute on function public.consume_auth_rate_limit(text, text, integer, integer) to service_role;
