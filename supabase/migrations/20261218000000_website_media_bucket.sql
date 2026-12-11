insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-media',
  'website-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read website media" on storage.objects;
create policy "Public can read website media"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'website-media');

drop policy if exists "Website media is admin-only insert" on storage.objects;
create policy "Website media is admin-only insert"
  on storage.objects as restrictive for insert
  to anon, authenticated
  with check (bucket_id <> 'website-media');

drop policy if exists "Website media is admin-only update" on storage.objects;
create policy "Website media is admin-only update"
  on storage.objects as restrictive for update
  to anon, authenticated
  using (bucket_id <> 'website-media')
  with check (bucket_id <> 'website-media');

drop policy if exists "Website media is admin-only delete" on storage.objects;
create policy "Website media is admin-only delete"
  on storage.objects as restrictive for delete
  to anon, authenticated
  using (bucket_id <> 'website-media');
