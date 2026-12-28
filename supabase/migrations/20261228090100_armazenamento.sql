-- Q'Há: ficheiros. Caminho: <id do organizador>/<id do evento>/<ficheiro>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('event-documents', 'event-documents', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png']),
  ('event-images', 'event-images', true, 5242880,
   array['image/jpeg', 'image/png', 'image/webp']);

create policy "organizador le os seus ficheiros" on storage.objects
  for select to authenticated
  using (bucket_id in ('event-documents', 'event-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "organizador carrega ficheiros" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('event-documents', 'event-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and exists (select 1 from public.organizers o where o.id = (select auth.uid())));

create policy "organizador apaga os seus ficheiros" on storage.objects
  for delete to authenticated
  using (bucket_id in ('event-documents', 'event-images')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
