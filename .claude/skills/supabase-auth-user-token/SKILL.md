---
name: supabase-auth-user-token
description: "Use for any sign-in, session, role, profile, super-admin or server-function auth question: Supabase email/password and Google sign-in with only SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY and the user's own access token, no privileged key, roles in public.profiles, owner-only manual promotion."
---

# Supabase Auth with the user's own token (Step 11, 2026-12-10)

- **Two values only:** `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`), plus the signed-in user's access token. **No service-role, secret or admin key** in Netlify, the runtime, the browser, tests or examples. Never call `auth.admin.*`.
- **Server functions act as the user:** forward `Authorization: Bearer <user token>` with `apikey: <publishable key>`, so RLS applies to every query.
- **Every Agents / chat / Approve request:**
  1. Validate the token with Supabase Auth (`GET /auth/v1/user`, i.e. `getUser(token)`).
  2. Read the caller's own `profiles` row under RLS.
  3. Require `is_super_admin = true`, else return 401/403.
  4. Only then run the class-flow rechecks.
- **Roles:**
  - `profiles.role` is `client` (default) or `coach`. `profiles.is_super_admin` is a separate flag, with at most one.
  - Users can edit `display_name` only. A guard trigger blocks any change to role, flag or id from API roles.
  - Super admin grants **no client data**. Coach access needs `role = 'coach'` plus a `coach_assignments` row.
- **Promotion:** owner-only, in the owner's SQL editor: `supabase/manual/promote-super-admin.sql`. Run the read-only PART 1 first, then the guarded PART 2. It needs **Confirm email ON**.
- **Anything that seems to need privilege** becomes one of:
  - a `security definer` function with `set search_path = ''` in the **non-exposed `private` schema**, with tight checks, or
  - an owner-only manual SQL step.
- **Sign-in flows:** `signUp` (Confirm email ON), `signInWithPassword`, `signOut`, `resetPasswordForEmail` then `updateUser`, `signInWithOAuth({provider:'google'})` (PKCE). Production redirect URLs are exact paths.
- **Browser build:** map exactly the two names with Vite `define`. Don't rename them to `VITE_*`, and don't widen `envPrefix`.
- **Tests:** `bash supabase/tests/run-local-mock.sh` is a **local mock, not real Supabase**. Label it that way. Real Supabase, Google and email delivery are "Needs account".
- Plans: `docs/login-plan.md`, `docs/private-storage-plan.md`, `docs/supabase-setup-checklist.md`. Sources: `knowledge/supabase-auth-engineer/docs/supabase-auth-sources.md`.
