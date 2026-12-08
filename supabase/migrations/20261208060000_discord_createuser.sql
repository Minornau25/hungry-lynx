alter table public.employee_invitations
  add column if not exists username text;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'employee_invitations_username_format'
       and conrelid = 'public.employee_invitations'::regclass
  ) then
    alter table public.employee_invitations
      add constraint employee_invitations_username_format
      check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,23}$');
  end if;
end;
$$;

create or replace function public.create_employee_invitation(
  p_code_hash text,
  p_discord_user_id text,
  p_role text,
  p_username text,
  p_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

  insert into public.employee_invitations (
    code_hash,
    discord_user_id,
    role,
    username,
    expires_at
  )
  values (
    p_code_hash,
    p_discord_user_id,
    p_role,
    p_username,
    p_expires_at
  );

  return true;
end;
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

  if not found
     or invitation.used_at is not null
     or invitation.expires_at <= now()
     or (invitation.username is not null and invitation.username <> p_username) then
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

revoke all on function public.create_employee_invitation(text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.create_employee_invitation(text, text, text, text, timestamptz) to service_role;
