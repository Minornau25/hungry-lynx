alter table realtime.messages enable row level security;

drop policy if exists "Portal employees can receive change broadcasts"
  on realtime.messages;

create policy "Portal employees can receive change broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    extension = 'broadcast'
    and topic = 'employee-portal'
    and exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role = 'employee'
        and profiles.portal_access_enabled = true
    )
  );
