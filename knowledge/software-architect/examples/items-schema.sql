-- Worked example (sketch). SUPERSEDED in Step 11 (2026-12-10, decisions D24-D25) by the tested migration
-- supabase/migrations/20261210000200_items_and_sharing.sql. Kept short as Ines's design note, aligned to it.
--
-- Changes from the Step 7-9 sketch:
--   * coach access no longer comes from an app_metadata JWT claim (writing that needs a privileged key);
--   * a coach reads ONLY shared items of clients ASSIGNED to them; unshared drafts are owner-only;
--   * the super-admin flag grants no client data.
create table public.items (
  id          uuid primary key,                -- client-generated at capture: retries upsert, never duplicate
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  visibility  text not null default 'draft' check (visibility in ('draft', 'shared')),
  shared_at   timestamptz,                     -- set by a trigger, never by the client
  status      text not null default 'open' check (status in ('open', 'resolved')),
  body        text,
  media_path  text,                            -- {owner_id}/{id}/... inside the private `media` bucket
  created_at  timestamptz not null default now()
);
alter table public.items enable row level security;
create policy items_owner_select on public.items
  for select to authenticated using (owner_id = (select auth.uid()));
-- (owner insert/update/delete policies: same predicate, see the migration)
create policy items_assigned_coach_select_shared on public.items
  for select to authenticated
  using (visibility = 'shared' and private.is_assigned_coach(owner_id));  -- role = 'coach' AND assignment row
