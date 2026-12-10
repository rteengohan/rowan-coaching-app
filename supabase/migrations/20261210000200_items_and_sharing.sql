-- Step 11 (login planning): coach assignment + capture items with the settled sharing rule.
--
-- Settled requirement (owner's brief): a client's unshared draft stays private even from the coach.
-- Only an item the client deliberately shared is visible, and only to that client's assigned coach.
-- No AI ever reads these rows (client content stays out of Claude, GitHub and the software agents).
--
-- Scope: the minimum needed to prove the access model. The coach's review, agenda roll-forward and
-- follow-ups go in SEPARATE tables keyed by item_id (schema step, Ines), behind the same assignment check,
-- so items has no review/status column that the client could write (peer review N1).
--
-- Retries (decision D7): the phone CREATES an item with `insert ... on conflict (id) do nothing`
-- (PostgREST: Prefer: resolution=ignore-duplicates), which needs INSERT only. Later edits are separate
-- PATCH/UPDATE calls. A merge-style upsert is deliberately not supported: it would replay a stale outbox
-- payload over a newer share/unshare and needs UPDATE on id (peer review B1). An owner update without id
-- is an ordinary owner edit; protecting edits against stale replays (an updated_at precondition) is the
-- outbox's job (Kai).

-- ---------------------------------------------------------------------------------------------
-- Coach assignment: one coach per client. Only the super admin manages it, as themself, under RLS,
-- and only a profile whose role is 'coach' can be assigned. The super-admin flag itself never grants
-- access to items or media; access needs role = 'coach' AND this assignment row.
-- ---------------------------------------------------------------------------------------------
create table public.coach_assignments (
  client_id   uuid primary key references public.profiles (id) on delete cascade,  -- one coach per client
  coach_id    uuid not null references public.profiles (id) on delete restrict,
  assigned_at timestamptz not null default now(),
  constraint coach_assignments_not_self check (client_id <> coach_id)
);

create index coach_assignments_coach_idx on public.coach_assignments (coach_id);

alter table public.coach_assignments enable row level security;
revoke all on public.coach_assignments from anon, authenticated;
grant select, insert, delete on public.coach_assignments to authenticated;
grant update (coach_id) on public.coach_assignments to authenticated;

create function private.is_assigned_coach(client uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.coach_assignments a
    where a.client_id = client
      and a.coach_id = (select auth.uid())
  ) and private.has_coach_role((select auth.uid()))
$$;

revoke all on function private.is_assigned_coach(uuid) from public;
grant execute on function private.is_assigned_coach(uuid) to authenticated;

create policy coach_assignments_select on public.coach_assignments
  for select to authenticated
  using (client_id = (select auth.uid())
         or coach_id = (select auth.uid())
         or (select private.is_super_admin()));

create policy coach_assignments_insert_super_admin on public.coach_assignments
  for insert to authenticated
  with check ((select private.is_super_admin()) and private.has_coach_role(coach_id));

create policy coach_assignments_update_super_admin on public.coach_assignments
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()) and private.has_coach_role(coach_id));

create policy coach_assignments_delete_super_admin on public.coach_assignments
  for delete to authenticated
  using ((select private.is_super_admin()));

-- The assigned coach may read the client's profile (display name for the inbox).
create policy profiles_select_assigned_coach on public.profiles
  for select to authenticated
  using (private.is_assigned_coach(id));

-- ---------------------------------------------------------------------------------------------
-- Items: client-generated UUID (decision D7), draft by default, shared only by the owner's action.
-- ---------------------------------------------------------------------------------------------
create table public.items (
  id          uuid primary key,  -- generated on the phone at capture; retries insert-ignore, never duplicate
  owner_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('question', 'form_video', 'voice_memo', 'photo', 'note')),
  body        text check (body is null or char_length(body) <= 4000),
  media_path  text,
  visibility  text not null default 'draft' check (visibility in ('draft', 'shared')),
  shared_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Media for an item lives under the owner's folder in the private bucket: {owner_id}/{item_id}/{file}
  -- Exactly {owner}/{item}/{file}: one file-name segment, safe characters, no '..' (peer review, Vera #4).
  constraint items_media_path_owned check (
    media_path is null or (
      left(media_path, 74) = owner_id::text || '/' || id::text || '/'
      and substr(media_path, 75) ~ '^[A-Za-z0-9._-]{1,100}$'
      and substr(media_path, 75) !~ '^\.\.?$'
    )
  )
);

create index items_owner_visibility_idx on public.items (owner_id, visibility);

alter table public.items enable row level security;
revoke all on public.items from anon, authenticated;
grant select, delete on public.items to authenticated;
grant insert (id, kind, body, media_path, visibility) on public.items to authenticated;
grant update (kind, body, media_path, visibility) on public.items to authenticated;

create function private.items_bookkeeping()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id <> old.id or new.owner_id <> old.owner_id then
      raise exception 'item id and owner are immutable' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
  end if;
  -- shared_at is set by the database, never by the client
  if new.visibility = 'shared' then
    new.shared_at := case when tg_op = 'UPDATE' and old.visibility = 'shared' then old.shared_at else now() end;
  else
    new.shared_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.items_bookkeeping() from public;

create trigger items_bookkeeping
  before insert or update on public.items
  for each row execute function private.items_bookkeeping();

create policy items_owner_select on public.items
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy items_owner_insert on public.items
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy items_owner_update on public.items
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy items_owner_delete on public.items
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- The assigned coach reads shared items only. Drafts never match. Read-only for now.
create policy items_assigned_coach_select_shared on public.items
  for select to authenticated
  using (visibility = 'shared' and private.is_assigned_coach(owner_id));
