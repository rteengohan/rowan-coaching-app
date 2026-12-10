-- =============================================================================================
-- OWNER-ONLY, ONE-TIME, MANUAL. Run in the owner's own Supabase SQL editor. Never in a migration,
-- never from the app, never by an agent. Do not screenshot or paste the results anywhere: they show a
-- real email address. This file holds placeholders only.
-- =============================================================================================
-- Why manual SQL: the class design has no service-role, secret or admin key anywhere, so no API call
-- can change a role. The SQL editor runs as the database owner, and the guard trigger additionally
-- requires the transaction-local flag set in PART 2, so an accidental UPDATE is refused.
--
-- Run the parts SEPARATELY, in order:
--   PART 1  Verify (read-only SELECT). Replace the placeholder email, run, read the row.
--   PART 2  Promote to super admin (Agents console only; grants no client data access).
--   PART 3  Optional, separate: give the same verified account the coach role.
--   PART 4  Read-only check afterwards.
-- Each guarded part refuses unless exactly one verified user matches BOTH the pasted id and the email.
-- PRECONDITION: Authentication > Email > "Confirm email" is ON. With it off, Supabase marks every email
-- as confirmed, so email_confirmed_at would no longer prove anything (docs/supabase-setup-checklist.md).
-- =============================================================================================


-- >>> PART 1: VERIFY (read-only) ---------------------------------------------------------------
-- Replace owner-candidate@example.com with the account you just signed up with, then run.
-- Expect exactly ONE row with email_confirmed = true, a provider you recognise (email or google),
-- not banned, not deleted, not anonymous, is_super_admin = false and existing_super_admins = 0.
select
  u.id                                    as auth_user_id,
  u.email,
  (u.email_confirmed_at is not null)      as email_confirmed,
  u.email_confirmed_at,
  u.raw_app_meta_data ->> 'provider'      as first_provider,
  (select string_agg(i.provider, ', ' order by i.provider)
     from auth.identities i where i.user_id = u.id) as linked_providers,
  u.created_at,
  u.last_sign_in_at,
  u.banned_until,
  u.deleted_at,
  u.is_anonymous,
  p.role                                  as profile_role,
  p.is_super_admin,
  (select count(*) from public.profiles where is_super_admin) as existing_super_admins
from auth.users u
left join public.profiles p on p.id = u.id
where lower(u.email) = lower('owner-candidate@example.com');
-- <<< END PART 1


-- >>> PART 2: PROMOTE TO SUPER ADMIN (one transaction) -----------------------------------------
-- Paste auth_user_id from PART 1 and the same email. Everything rolls back on any refusal.
begin;
do $$
declare
  v_id_text   text := 'PASTE-AUTH-USER-ID-FROM-PART-1';
  v_email     text := 'owner-candidate@example.com';
  v_uid       uuid;
  v_matches   int;
  v_user      record;
  v_updated   int;
begin
  if v_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'REFUSED: paste the auth_user_id from PART 1 (placeholder still present)';
  end if;
  -- The placeholder is spelled in two pieces so a find-and-replace of the email cannot also rewrite this check.
  if lower(v_email) = 'owner-candidate' || '@example.com' then
    raise exception 'REFUSED: replace the placeholder email with the verified account''s email';
  end if;
  v_uid := v_id_text::uuid;

  select count(*) into v_matches
    from auth.users u where u.id = v_uid and lower(u.email) = lower(v_email);
  if v_matches <> 1 then
    raise exception 'REFUSED: id and email do not identify exactly one user (found %)', v_matches;
  end if;

  select u.* into v_user from auth.users u where u.id = v_uid;
  if v_user.email_confirmed_at is null then
    raise exception 'REFUSED: identity not verified (email not confirmed)';
  end if;
  if coalesce(v_user.is_anonymous, false) then
    raise exception 'REFUSED: anonymous user';
  end if;
  if v_user.deleted_at is not null or (v_user.banned_until is not null and v_user.banned_until > now()) then
    raise exception 'REFUSED: user is deleted or banned';
  end if;
  if not exists (select 1 from auth.identities i where i.user_id = v_uid) then
    raise exception 'REFUSED: user has no sign-in identity';
  end if;

  -- Serialise against a concurrent run, then enforce the single-super-admin rule.
  lock table public.profiles in share row exclusive mode;
  if exists (select 1 from public.profiles where is_super_admin) then
    raise exception 'REFUSED: a super admin already exists; demote them first (separate, deliberate step)';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'REFUSED: no profile row for this user';
  end if;

  perform set_config('app.allow_role_change', 'owner-manual', true);  -- this transaction only
  update public.profiles set is_super_admin = true
   where id = v_uid and not is_super_admin;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'REFUSED: expected to update exactly one profile, updated %', v_updated;
  end if;
  raise notice 'PROMOTED: % is now the single super admin', v_uid;
end
$$;
commit;
-- <<< END PART 2


-- >>> PART 3 (OPTIONAL, SEPARATE): GIVE A VERIFIED ACCOUNT THE COACH ROLE ------------------------
-- Super admin and coach are separate on purpose: super admin alone grants no client data.
-- PART 3 works on ANY verified account you paste (it is not tied to the super admin). Whether the coach
-- account is the same as the super-admin account is your decision (docs/open-questions.md, Q22):
-- the same account means the Agents-console sign-in can also read assigned clients' shared items.
-- Coach access to a client also needs a coach assignment (made later in the app, under RLS).
begin;
do $$
declare
  v_id_text   text := 'PASTE-AUTH-USER-ID-FROM-PART-1';
  v_email     text := 'owner-candidate@example.com';
  v_uid       uuid;
  v_updated   int;
begin
  if v_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'REFUSED: paste the auth_user_id from PART 1 (placeholder still present)';
  end if;
  -- The placeholder is spelled in two pieces so a find-and-replace of the email cannot also rewrite this check.
  if lower(v_email) = 'owner-candidate' || '@example.com' then
    raise exception 'REFUSED: replace the placeholder email with the verified account''s email';
  end if;
  v_uid := v_id_text::uuid;
  if (select count(*) from auth.users u
       where u.id = v_uid and lower(u.email) = lower(v_email)
         and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
         and u.deleted_at is null and (u.banned_until is null or u.banned_until <= now())) <> 1 then
    raise exception 'REFUSED: not exactly one verified, active user with that id and email';
  end if;
  if not exists (select 1 from auth.identities i where i.user_id = v_uid) then
    raise exception 'REFUSED: user has no sign-in identity';
  end if;

  perform set_config('app.allow_role_change', 'owner-manual', true);
  update public.profiles set role = 'coach' where id = v_uid and role = 'client';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'REFUSED: expected one client profile to become coach, updated %', v_updated;
  end if;
  raise notice 'COACH ROLE GRANTED: %', v_uid;
end
$$;
commit;
-- <<< END PART 3


-- >>> PART 4: CHECK (read-only) ----------------------------------------------------------------
select id, role, is_super_admin, updated_at
from public.profiles
where is_super_admin or role = 'coach';
-- <<< END PART 4
