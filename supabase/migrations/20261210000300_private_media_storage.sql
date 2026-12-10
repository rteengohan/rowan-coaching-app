-- Step 11 (login planning): private media bucket with owner-path ownership and shared-item coach read.
--
-- Object path inside the private bucket `media`:   {auth.uid()}/{item_uuid}/{file}
-- (written as media/{auth.uid()}/... in the docs: bucket id, then the owner's folder.)
--
-- * The owner may upload, read, overwrite (TUS resume / upsert) and delete objects in their own folder.
-- * The assigned coach may READ an object only when its item row is shared and belongs to that owner.
--   Unshared drafts are never readable by the coach.
-- * No public access, no listing of other folders, no secret key: uploads and signed URLs are created
--   with the user's own access token, so these policies always apply.
-- * Retention and deletion rules are an open owner decision (docs/open-questions.md, Q8). The owner
--   delete policy below matches the current default ("client can delete") and can be dropped.

insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do update set public = false;

create function private.is_uuid(t text)
returns boolean
language sql immutable set search_path = ''
as $$
  select t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;

revoke all on function private.is_uuid(text) from public;
grant execute on function private.is_uuid(text) to authenticated;

-- True when the object is {owner}/{item}/{file}, the item is shared by that owner,
-- and the caller is that owner's assigned coach.
create function private.coach_can_read_media(object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := storage.foldername(object_name);
begin
  if coalesce(array_length(parts, 1), 0) <> 2
     or not private.is_uuid(parts[1]) or not private.is_uuid(parts[2]) then
    return false;
  end if;
  return exists (
           select 1 from public.items i
           where i.id = parts[2]::uuid
             and i.owner_id = parts[1]::uuid
             and i.visibility = 'shared')
         and private.is_assigned_coach(parts[1]::uuid);
end;
$$;

revoke all on function private.coach_can_read_media(text) from public;
grant execute on function private.coach_can_read_media(text) to authenticated;

create policy rowan_media_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'media'
         and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy rowan_media_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media'
              and (storage.foldername(name))[1] = (select auth.uid()::text)
              and coalesce(array_length(storage.foldername(name), 1), 0) = 2
              and private.is_uuid((storage.foldername(name))[2]));

create policy rowan_media_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'media'
         and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (bucket_id = 'media'
              and (storage.foldername(name))[1] = (select auth.uid()::text)
              and coalesce(array_length(storage.foldername(name), 1), 0) = 2
              and private.is_uuid((storage.foldername(name))[2]));

create policy rowan_media_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'media'
         and (storage.foldername(name))[1] = (select auth.uid()::text));

create policy rowan_media_assigned_coach_select_shared on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and private.coach_can_read_media(name));
