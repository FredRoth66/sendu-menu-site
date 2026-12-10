-- sendu.menu — image storage
-- Public bucket; files live at {restaurant_id}/{item_id}/{filename}.
-- Only owners/managers of that restaurant (or platform admin) can upload/replace/delete.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do nothing;

create policy menu_images_write on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images'
              and public.can_edit_menu(((storage.foldername(name))[1])::uuid));
create policy menu_images_update on storage.objects for update to authenticated
  using (bucket_id = 'menu-images'
         and public.can_edit_menu(((storage.foldername(name))[1])::uuid));
create policy menu_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images'
         and public.can_edit_menu(((storage.foldername(name))[1])::uuid));
