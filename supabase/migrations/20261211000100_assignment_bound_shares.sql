-- Q23 (pilot, conservative): a coach sees only what a client deliberately shared with THAT coach
-- under ONE specific assignment instance. Development branch only; NOT applied to any live
-- database. Rowan applies migrations at provisioning. No existing rows are deleted.
--
-- What changes
--   1. Every coach assignment gets a server-generated grant_id that changes on any coach change
--      (A->B, B->A) and on remove/re-add, even for the same coach. Callers can't choose or keep it.
--   2. A share is an explicit record (public.item_shares) bound to owner, coach and grant_id, with
--      a snapshot of the question text and at most one exact media path. Editing the item later
--      doesn't change what was shared; re-sharing needs a new explicit call.
--   3. The old path (items.visibility = 'shared' + "is assigned coach") no longer grants anything,
--      so historical shares are never inherited by a replacement or re-added coach.
--   4. One short coach reply per share, in a separate protected record (public.share_replies).
--   5. Media: the coach reads only the exact media_path of a live share addressed to them.
-- Clients reach this only through the RPCs below (security definer, auth.uid() checked first).

-- 1. Assignment instance ----------------------------------------------------------------------
alter table public.coach_assignments add column grant_id uuid not null default gen_random_uuid();
create unique index coach_assignments_grant_id_key on public.coach_assignments (grant_id);

create function private.assignment_grant()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.coach_id is distinct from old.coach_id or new.client_id is distinct from old.client_id then
    new.grant_id := gen_random_uuid();  -- never caller-supplied
    new.assigned_at := now();
  else
    new.grant_id := old.grant_id;
  end if;
  return new;
end;
$$;
revoke all on function private.assignment_grant() from public;
create trigger coach_assignments_grant
  before insert or update on public.coach_assignments
  for each row execute function private.assignment_grant();
-- Column privileges stay as before: update (coach_id) only, so grant_id can't be updated directly.

-- 2. Explicit shares ---------------------------------------------------------------------------
create table public.item_shares (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items (id) on delete cascade,
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  coach_id    uuid not null references public.profiles (id) on delete restrict,
  grant_id    uuid not null,
  body        text check (body is null or char_length(body) <= 4000),  -- snapshot at share time
  media_path  text,                                                     -- snapshot: exact object only
  request_id  uuid not null,                                            -- client idempotency key
  shared_at   timestamptz not null default now(),
  revoked_at  timestamptz,
  constraint item_shares_request_unique unique (owner_id, request_id)
);
create unique index item_shares_one_live on public.item_shares (item_id, grant_id) where revoked_at is null;
create index item_shares_coach_idx on public.item_shares (coach_id) where revoked_at is null;

create table public.share_replies (
  id          uuid primary key default gen_random_uuid(),
  share_id    uuid not null unique references public.item_shares (id) on delete cascade,  -- one reply
  coach_id    uuid not null references public.profiles (id) on delete restrict,
  body        text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at  timestamptz not null default now()
);

alter table public.item_shares enable row level security;
alter table public.share_replies enable row level security;
revoke all on public.item_shares, public.share_replies from anon, authenticated;
grant select on public.item_shares, public.share_replies to authenticated;  -- writes only via RPCs

-- A share is live for its coach only while not withdrawn, the coach still holds the coach role,
-- and the SAME assignment instance (grant_id) is still current.
create function private.share_is_live(p_share uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.item_shares s
    join public.coach_assignments a
      on a.client_id = s.owner_id and a.coach_id = s.coach_id and a.grant_id = s.grant_id
    where s.id = p_share and s.revoked_at is null
  ) and exists (
    select 1 from public.item_shares s where s.id = p_share and private.has_coach_role(s.coach_id)
  )
$$;
revoke all on function private.share_is_live(uuid) from public;
grant execute on function private.share_is_live(uuid) to authenticated;

create policy item_shares_owner_select on public.item_shares
  for select to authenticated
  using (owner_id = (select auth.uid()));
create policy item_shares_recipient_select on public.item_shares
  for select to authenticated
  using (coach_id = (select auth.uid()) and private.share_is_live(id));

-- The client keeps the reply on their own share; the coach sees it only while the share is live.
create policy share_replies_owner_select on public.share_replies
  for select to authenticated
  using (exists (select 1 from public.item_shares s where s.id = share_id and s.owner_id = (select auth.uid())));
create policy share_replies_coach_select on public.share_replies
  for select to authenticated
  using (coach_id = (select auth.uid()) and private.share_is_live(share_id));

-- 3. Retire the old, inheritable path (no rows are touched) -----------------------------------
drop policy items_assigned_coach_select_shared on public.items;

-- 5. Media: exact path of a live share addressed to this coach. Same signature and grants.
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
    select 1 from public.item_shares s
    where s.owner_id = parts[1]::uuid
      and s.item_id = parts[2]::uuid
      and s.media_path is not null
      and s.media_path = object_name
      and s.coach_id = (select auth.uid())
      and private.share_is_live(s.id));
end;
$$;
revoke all on function private.coach_can_read_media(text) from public;
grant execute on function private.coach_can_read_media(text) to authenticated;

-- A shared photo can't be overwritten in place while any share of it is unrevoked, so the coach
-- always sees what the client previewed. Withdraw first to replace it. (Delete stays allowed.)
create function private.media_is_shared(object_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.item_shares s where s.media_path = object_name and s.revoked_at is null)
$$;
revoke all on function private.media_is_shared(text) from public;
grant execute on function private.media_is_shared(text) to authenticated;

drop policy rowan_media_owner_update on storage.objects;
create policy rowan_media_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'media'
         and (storage.foldername(name))[1] = (select auth.uid()::text)
         and not private.media_is_shared(name))
  with check (bucket_id = 'media'
              and (storage.foldername(name))[1] = (select auth.uid()::text)
              and coalesce(array_length(storage.foldername(name), 1), 0) = 2
              and private.is_uuid((storage.foldername(name))[2])
              and not private.media_is_shared(name));

-- 6. RPCs for the client and coach UI -----------------------------------------------------------
-- my_coach(): who the signed-in client is assigned to right now (minimal label) and the grant id
-- to pass back to share_question. Empty when unassigned.
create function public.my_coach()
returns table (grant_id uuid, coach_label text)
language sql stable security definer set search_path = ''
as $$
  select a.grant_id, coalesce(nullif(btrim(p.display_name), ''), 'Your coach')
  from public.coach_assignments a
  join public.profiles p on p.id = a.coach_id
  where a.client_id = (select auth.uid()) and private.has_coach_role(a.coach_id)
$$;

-- share_question(): explicitly share one own item with the CURRENT coach.
--   p_expected_grant must equal my_coach().grant_id (else 'stale_assignment').
--   p_media_path must equal the item's media_path exactly (null only if the item has none), and the
--   object must exist (else 'media_missing'), so text is never sent alone when a photo was selected.
--   Same p_request with the same arguments returns the same share (safe retry); a new request for an
--   item that is already shared under this grant is refused ('already_shared').
create function public.share_question(p_item uuid, p_expected_grant uuid, p_media_path text, p_request uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  it public.items;
  a public.coach_assignments;
  prior public.item_shares;
  new_id uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_item is null or p_expected_grant is null or p_request is null then
    raise exception 'missing_argument' using errcode = '22023';
  end if;
  select * into prior from public.item_shares where owner_id = uid and request_id = p_request;
  if found then
    if prior.item_id = p_item and prior.grant_id = p_expected_grant
       and prior.media_path is not distinct from p_media_path and prior.revoked_at is null then
      return prior.id;  -- idempotent retry of the same request
    end if;
    raise exception 'request_reused' using errcode = '22023';
  end if;
  select * into it from public.items where id = p_item and owner_id = uid for update;
  if not found then raise exception 'item_not_found' using errcode = '42501'; end if;
  select * into a from public.coach_assignments where client_id = uid for share;
  if not found or a.grant_id <> p_expected_grant or not private.has_coach_role(a.coach_id) then
    raise exception 'stale_assignment' using errcode = '40001';
  end if;
  if p_media_path is not null and left(p_media_path, 74) <> uid::text || '/' || p_item::text || '/' then
    raise exception 'media_mismatch' using errcode = '22023';  -- own item folder only (defense in depth)
  end if;
  if it.media_path is distinct from p_media_path then
    raise exception 'media_mismatch' using errcode = '22023';
  end if;
  if p_media_path is not null and not exists (
       select 1 from storage.objects o where o.bucket_id = 'media' and o.name = p_media_path) then
    raise exception 'media_missing' using errcode = '22023';
  end if;
  if coalesce(btrim(it.body), '') = '' and p_media_path is null then
    raise exception 'empty_share' using errcode = '22023';
  end if;
  if exists (select 1 from public.item_shares s
             where s.item_id = p_item and s.grant_id = a.grant_id and s.revoked_at is null) then
    raise exception 'already_shared' using errcode = '23505';
  end if;
  insert into public.item_shares (item_id, owner_id, coach_id, grant_id, body, media_path, request_id)
  values (p_item, uid, a.coach_id, a.grant_id, it.body, p_media_path, p_request)
  returning id into new_id;
  return new_id;
end;
$$;

-- withdraw_share(): the owner withdraws; the coach immediately loses the question, media and reply.
-- Withdrawing twice is a no-op. To share again, call share_question with a NEW request id.
create function public.withdraw_share(p_share uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from public.item_shares where id = p_share and owner_id = uid) then
    raise exception 'share_not_found' using errcode = '42501';
  end if;
  update public.item_shares set revoked_at = now() where id = p_share and revoked_at is null;
end;
$$;

-- reply_to_share(): the recipient coach of a live share leaves one short reply. Retrying with the
-- same text returns the same reply; a different second reply is refused ('already_replied').
create function public.reply_to_share(p_share uuid, p_body text)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  s public.item_shares;
  prior public.share_replies;
  new_id uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into s from public.item_shares where id = p_share;
  if not found or s.coach_id <> uid or not private.share_is_live(p_share) then
    raise exception 'share_not_found' using errcode = '42501';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 1000 then
    raise exception 'bad_reply' using errcode = '22023';
  end if;
  select * into prior from public.share_replies where share_id = p_share;
  if found then
    if prior.body = btrim(p_body) then return prior.id; end if;
    raise exception 'already_replied' using errcode = '23505';
  end if;
  insert into public.share_replies (share_id, coach_id, body) values (p_share, uid, btrim(p_body))
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.my_coach(), public.share_question(uuid, uuid, text, uuid),
  public.withdraw_share(uuid), public.reply_to_share(uuid, text) from public, anon;
grant execute on function public.my_coach(), public.share_question(uuid, uuid, text, uuid),
  public.withdraw_share(uuid), public.reply_to_share(uuid, text) to authenticated;
