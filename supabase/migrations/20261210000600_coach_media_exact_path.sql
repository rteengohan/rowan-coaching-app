-- Narrow forward fix (2026-12-10): a coach may read ONLY the exact media object recorded on a
-- shared item (items.media_path), not every object in that item's folder. Before this, a shared
-- item's folder `{owner}/{item}/` exposed any sibling object the owner placed there (for example
-- an unshared retake). Same signature, same grants; policies keep calling this helper.
-- Not applied to any live database by the agents: Rowan applies migrations at provisioning.
create or replace function private.coach_can_read_media(object_name text)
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
             and i.visibility = 'shared'
             and i.media_path is not null
             and i.media_path = object_name)
         and private.is_assigned_coach(parts[1]::uuid);
end;
$$;

revoke all on function private.coach_can_read_media(text) from public;
grant execute on function private.coach_can_read_media(text) to authenticated;
