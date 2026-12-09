drop policy if exists "Public can read website content" on public.website_content;
create policy "Public can read website content"
  on public.website_content for select
  to anon, authenticated
  using (true);

revoke insert, update, delete on public.website_content from anon, authenticated;
grant select on public.website_content to anon, authenticated;
grant all on public.website_content to service_role;
