-- Step 12: durable, shared Agents-console state (proposals, idempotency, rate limits, spend, audit).
-- Reached only with the signed-in super admin's own access token and the publishable key (D23):
-- RLS below is the whole gate. No privileged key, no client data (D27). Fictional/test use only
-- until Rowan provisions the project.
--
-- Atomicity:
--   proposals.id and idempotency.key are primary keys, so a duplicate INSERT fails (HTTP 409).
--   A status change is UPDATE ... WHERE id = ? AND status = ?, so only one caller can move a proposal.

create table public.agent_console_proposals (
  id uuid primary key,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'approving', 'committed', 'rejected', 'stale')),
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agent_console_idempotency (
  key text primary key check (key ~ '^[A-Za-z0-9_-]{16,128}$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  proposal_id uuid not null,
  state text not null check (state in ('in_progress', 'done')),
  response_status int,
  response_body jsonb,
  created_at timestamptz not null default now()
);

create table public.agent_console_events (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('propose', 'approve')),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index agent_console_events_window on public.agent_console_events (user_id, kind, at);

create table public.agent_console_spend (
  id bigint generated always as identity primary key,
  day date not null,
  usd numeric(10, 4) not null check (usd >= 0 and usd < 100),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index agent_console_spend_day on public.agent_console_spend (day);

create table public.agent_console_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  action text not null check (action in ('propose', 'approve', 'reject')),
  outcome text not null,
  proposal_id uuid,
  diff_hash text,
  base_sha text,
  commit_sha text
);

alter table public.agent_console_proposals enable row level security;
alter table public.agent_console_idempotency enable row level security;
alter table public.agent_console_events enable row level security;
alter table public.agent_console_spend enable row level security;
alter table public.agent_console_audit enable row level security;

-- Proposals: super admins read; they insert and update only their own rows. No delete.
create policy console_proposals_select on public.agent_console_proposals
  for select to authenticated using ((select private.is_super_admin()) and created_by = (select auth.uid()));
create policy console_proposals_insert on public.agent_console_proposals
  for insert to authenticated with check ((select private.is_super_admin()) and created_by = (select auth.uid()));
create policy console_proposals_update on public.agent_console_proposals
  for update to authenticated
  using ((select private.is_super_admin()) and created_by = (select auth.uid()))
  with check ((select private.is_super_admin()) and created_by = (select auth.uid()));

-- Idempotency: own rows only; delete only an unfinished claim (released after a refusal).
create policy console_idem_select on public.agent_console_idempotency
  for select to authenticated using ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_idem_insert on public.agent_console_idempotency
  for insert to authenticated with check ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_idem_update on public.agent_console_idempotency
  for update to authenticated
  using ((select private.is_super_admin()) and user_id = (select auth.uid()))
  with check ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_idem_delete on public.agent_console_idempotency
  for delete to authenticated using ((select private.is_super_admin()) and user_id = (select auth.uid()) and state = 'in_progress');

-- Events, spend and audit: append-only for super admins (own rows); readable by super admins.
create policy console_events_select on public.agent_console_events
  for select to authenticated using ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_events_insert on public.agent_console_events
  for insert to authenticated with check ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_spend_select on public.agent_console_spend
  for select to authenticated using ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_spend_insert on public.agent_console_spend
  for insert to authenticated with check ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_audit_select on public.agent_console_audit
  for select to authenticated using ((select private.is_super_admin()) and user_id = (select auth.uid()));
create policy console_audit_insert on public.agent_console_audit
  for insert to authenticated with check ((select private.is_super_admin()) and user_id = (select auth.uid()));

-- Supabase grants table privileges to anon and authenticated by default; RLS is the gate, and
-- these revokes are a second layer: anon gets nothing, and the append-only tables cannot be
-- updated or deleted through the API (so rate-limit events, spend and the audit trail cannot be reset).
revoke all on public.agent_console_proposals, public.agent_console_idempotency, public.agent_console_events,
  public.agent_console_spend, public.agent_console_audit from anon, authenticated;
grant select, insert, update on public.agent_console_proposals to authenticated;
grant select, insert, update, delete on public.agent_console_idempotency to authenticated;
grant select, insert on public.agent_console_events to authenticated;
grant select, insert on public.agent_console_spend to authenticated;
grant select, insert on public.agent_console_audit to authenticated;
-- Nothing is granted to anon.

-- Second layer for proposals: after creation only the status (along an allowed transition) and
-- the commit sha may change. id, creator, path, base sha, content and diff hash are frozen.
create function private.guard_console_proposal_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.id <> old.id or new.created_by <> old.created_by then
    raise exception 'proposal identity is immutable';
  end if;
  if (new.data - 'status' - 'commitSha') <> (old.data - 'status' - 'commitSha') then
    raise exception 'proposal content is immutable';
  end if;
  if new.data ->> 'status' is distinct from new.status then
    raise exception 'status column and data.status must match';
  end if;
  if not ((old.status = 'pending' and new.status in ('approving', 'rejected', 'stale'))
       or (old.status = 'approving' and new.status in ('committed', 'pending', 'stale'))) then
    raise exception 'illegal proposal transition % -> %', old.status, new.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger agent_console_proposals_guard
  before update on public.agent_console_proposals
  for each row execute function private.guard_console_proposal_update();
