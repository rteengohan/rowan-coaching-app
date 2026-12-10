-- Step 11 (login planning): profiles linked to auth.users, ordinary role by default, no self-promotion.
--
-- Design rules (docs/login-plan.md):
--   * The app only ever uses SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY + the signed-in user's own access token.
--     No service-role, secret or admin key exists anywhere in the runtime, so every request runs as
--     `anon` or `authenticated` and RLS always applies.
--   * Roles live in public.profiles (not app_metadata: writing app_metadata needs a secret key).
--     `role` is client (ordinary, the default) or coach. `is_super_admin` is a SEPARATE flag that gates only
--     the Agents console and coach-assignment management. It grants NO access to client items or media:
--     reading a client's shared items needs role = 'coach' AND an assignment row for that client.
--   * Role changes are owner-only, by manual SQL in the owner's Supabase SQL editor
--     (supabase/manual/promote-super-admin.sql). The API can never change a role.
--   * Helper functions that read other rows are SECURITY DEFINER with search_path = '' and live in the
--     `private` schema, which must NOT be listed under "Exposed schemas" in the Data API settings.
--
-- Fictional data only. Nothing here contains a real identifier.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;  -- RLS policies call helpers here as the signed-in user

create type public.app_role as enum ('client', 'coach');

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         public.app_role not null default 'client',
  is_super_admin boolean not null default false,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user, created by trigger. role defaults to client and is_super_admin to false; only owner manual SQL can change either.';

-- At most one super admin, enforced by the database itself.
create unique index profiles_single_super_admin
  on public.profiles (is_super_admin) where is_super_admin;

alter table public.profiles enable row level security;

-- Least privilege: Supabase grants broad table privileges to anon/authenticated by default; take them back.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;  -- the only column a user may edit

-- ---------------------------------------------------------------------------------------------
-- Helpers (private schema, not exposed over the Data API)
-- ---------------------------------------------------------------------------------------------
create function private.role_of(uid uuid)
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = uid
$$;

create function private.is_super_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id = (select auth.uid())), false)
$$;

-- Coach capability comes from role = 'coach' only. is_super_admin never implies it.
create function private.has_coach_role(uid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.role_of(uid) = 'coach', false)
$$;

revoke all on function private.role_of(uuid), private.is_super_admin(), private.has_coach_role(uuid) from public;
grant execute on function private.is_super_admin(), private.has_coach_role(uuid) to authenticated;
-- private.role_of is only called from the other definer helpers (run as their owner), so no grant.

-- ---------------------------------------------------------------------------------------------
-- New auth user -> ordinary profile. The role is hard-coded; nothing from user metadata can set it.
-- ---------------------------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    'client',
    left(nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name',
                               new.raw_user_meta_data ->> 'full_name')), ''), 80)
  );
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- Guard: API roles can never change role or is_super_admin, an id or created_at, or insert a
-- non-default profile.
-- Second layer behind the column grant above. Owner manual SQL must also set a transaction-local
-- flag, so an accidental UPDATE in the SQL editor is refused too.
-- ---------------------------------------------------------------------------------------------
create function private.guard_profile_changes()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  api_role boolean := current_user in ('anon', 'authenticated', 'authenticator', 'service_role');
begin
  if tg_op = 'INSERT' then
    if (new.role <> 'client' or new.is_super_admin) and (api_role
        or coalesce(current_setting('app.allow_role_change', true), '') <> 'owner-manual') then
      raise exception 'new profiles must start as client without super admin' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id <> old.id then
    raise exception 'profile id is immutable' using errcode = '42501';
  end if;
  if (new.role is distinct from old.role or new.is_super_admin is distinct from old.is_super_admin)
     and (api_role
      or coalesce(current_setting('app.allow_role_change', true), '') <> 'owner-manual') then
    raise exception 'role changes are owner-only (supabase/manual/promote-super-admin.sql)'
      using errcode = '42501';
  end if;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.guard_profile_changes() from public;

create trigger profiles_guard
  before insert or update on public.profiles
  for each row execute function private.guard_profile_changes();

-- ---------------------------------------------------------------------------------------------
-- RLS policies on profiles (more in the next migration, once coach assignments exist)
-- ---------------------------------------------------------------------------------------------
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_super_admin on public.profiles
  for select to authenticated
  using ((select private.is_super_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No insert or delete policy: profiles are created by the trigger and removed by the auth.users cascade.
