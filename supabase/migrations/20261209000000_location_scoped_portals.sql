create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_key text not null unique,
  is_corporate boolean not null default false,
  created_at timestamptz not null default now(),
  constraint locations_name_length check (char_length(name) between 2 and 60)
);

alter table public.locations
  add column if not exists is_corporate boolean not null default false;

insert into public.locations (name, name_key, is_corporate)
values ('Hungry Lynx', 'hungry lynx', true)
on conflict (name_key) do update
  set is_corporate = true;

create unique index if not exists locations_single_corporate_idx
  on public.locations (is_corporate)
  where is_corporate;

alter table public.profiles
  add column if not exists location_id uuid references public.locations (id);

alter table public.employee_invitations
  add column if not exists location_id uuid references public.locations (id);

update public.profiles
   set location_id = (select id from public.locations where name_key = 'hungry lynx')
 where role = 'employee'
   and location_id is null;

update public.employee_invitations
   set location_id = (select id from public.locations where name_key = 'hungry lynx')
 where role = 'employee'
   and location_id is null;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'profiles_location_required'
       and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_location_required
      check (location_id is not null) not valid;
  end if;
end;
$$;

create index if not exists profiles_location_id_idx
  on public.profiles (location_id);

create index if not exists employee_invitations_location_id_idx
  on public.employee_invitations (location_id);

alter table public.locations enable row level security;

drop policy if exists "Users can read their assigned location" on public.locations;
create policy "Users can read their assigned location"
  on public.locations for select
  to authenticated
  using (
    exists (
      select 1
        from public.profiles
       where profiles.id = (select auth.uid())
         and profiles.location_id = locations.id
    )
  );

grant select on public.locations to authenticated;
grant all on public.locations to service_role;

create or replace function public.user_can_access_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.profiles
     where id = (select auth.uid())
       and location_id = p_location_id
  );
$$;

revoke all on function public.user_can_access_location(uuid) from public, anon;
grant execute on function public.user_can_access_location(uuid) to authenticated, service_role;

drop function if exists public.create_employee_invitation(text, text, text, text, timestamptz);
create function public.create_employee_invitation(
  p_code_hash text,
  p_discord_user_id text,
  p_role text,
  p_username text,
  p_expires_at timestamptz,
  p_location_name text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  location_name text;
  location_key text;
  selected_location_id uuid;
begin
  if p_code_hash is null
     or p_discord_user_id is null
     or p_role is null
     or p_username is null
     or p_expires_at is null
     or p_code_hash !~ '^[a-f0-9]{64}$'
     or p_discord_user_id !~ '^[0-9]{17,20}$'
     or p_role not in ('employee', 'collaborator')
     or p_username !~ '^[a-z0-9][a-z0-9._-]{2,23}$'
     or p_expires_at <= now()
     or p_expires_at > now() + interval '30 days' then
    raise exception 'Invalid invitation data';
  end if;

  if p_role = 'employee' then
    location_name := 'Hungry Lynx';
  else
    location_name := regexp_replace(btrim(coalesce(p_location_name, '')), '[[:space:]]+', ' ', 'g');
    if char_length(location_name) < 2
       or char_length(location_name) > 60
       or location_name ~ '[[:cntrl:]]' then
      raise exception 'Invalid collaborator location';
    end if;
    if lower(location_name) = 'hungry lynx' then
      raise exception 'Collaborator location name is reserved';
    end if;
  end if;
  location_key := lower(location_name);

  perform pg_advisory_xact_lock(hashtext(p_username), hashtext('employee-invitation'));
  perform pg_advisory_xact_lock(hashtext(p_discord_user_id), hashtext('employee-discord-user'));

  if exists (
    select 1
      from public.profiles
     where username = p_username
        or discord_user_id = p_discord_user_id
  ) or exists (
    select 1
      from public.employee_invitations
     where used_at is null
       and expires_at > now()
       and (username = p_username or discord_user_id = p_discord_user_id)
  ) then
    return false;
  end if;

  insert into public.locations (name, name_key, is_corporate)
  values (location_name, location_key, p_role = 'employee')
  on conflict (name_key) do update
    set name = excluded.name
  returning id into selected_location_id;

  insert into public.employee_invitations (
    code_hash,
    discord_user_id,
    role,
    username,
    location_id,
    expires_at
  )
  values (
    p_code_hash,
    p_discord_user_id,
    p_role,
    p_username,
    selected_location_id,
    p_expires_at
  );

  return true;
end;
$$;

revoke all on function public.create_employee_invitation(text, text, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.create_employee_invitation(text, text, text, text, timestamptz, text) to service_role;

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
       and location_id is not null
       and used_at is null
       and expires_at > now()
  );
$$;

drop function if exists public.register_with_invitation(text, uuid, text);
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
     or invitation.used_at is not null
     or invitation.expires_at <= now()
     or (invitation.username is not null and invitation.username <> p_username) then
    raise exception 'Invitation is invalid, unassigned or expired';
  end if;

  insert into public.profiles (id, username, role, discord_user_id, location_id)
  values (
    p_user_id,
    p_username,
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

revoke all on function public.register_with_invitation(text, uuid, text) from public, anon, authenticated;
grant execute on function public.register_with_invitation(text, uuid, text) to service_role;
