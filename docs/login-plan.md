# Login plan (Step 11): sign-in, roles, access and the Agents console check

*Written 2026-12-10 for Rowan's review. Planning and setup files only: no app code, no Supabase project, no provider setting changed. Sources: `knowledge/supabase-auth-engineer/docs/supabase-auth-sources.md` (official Supabase docs source, retrieved 2026-12-10 from the docs repository because supabase.com was blocked from this session).*

**Status:** the plan and SQL are **Needs account** (no Supabase project yet). The access model is tested only against a **local mock** (`supabase/tests/`, 89 checks). It has not been tested on real Supabase, Google or email delivery, or on a real phone.

## 1. Fixed rules (professor's constraints and Rowan's brief)

| Rule | What it means here |
|---|---|
| Two Supabase values only | The app is configured with **`SUPABASE_URL`** and **`SUPABASE_PUBLISHABLE_KEY`**, plus each signed-in user's **own access token**. |
| No privileged Supabase key | **No service-role, secret (`sb_secret_…`) or admin key** in Netlify, the runtime, the browser, tests or examples. Nothing calls `auth.admin.*`. |
| Server functions act as the user | A function forwards the caller's `Authorization: Bearer <user token>` to Supabase, so RLS applies to every query it makes. |
| Privilege by redesign | Anything that seemed to need a privileged key is either a tightly checked `security definer` SQL function in the non-exposed `private` schema, or an **owner-only manual SQL** step (for example `supabase/manual/promote-super-admin.sql`). |
| Unshared drafts are private | A client's unshared draft is invisible to everyone else, **including the coach**. Only a deliberately shared item is visible, and only to that client's **assigned coach**. |
| No AI on client data | Agenda roll-forward is a deterministic module. Client content never goes to Claude, GitHub or the software agents. |
| Class demo | Fictional clients and sample clips only. Live billing, email sending and spending stay off. |

## 2. Sign-in flows (Supabase Auth, browser client with the publishable key)

| Flow | Call | Redirect | Notes |
|---|---|---|---|
| Email sign-up | `auth.signUp({ email, password, options: { emailRedirectTo } })` | `<SITE>/auth/confirmed` | **Confirm email must be ON** (owner setting). With it off, Supabase marks every email as confirmed, and the promotion guard's "verified identity" check would mean nothing. |
| Email login | `auth.signInWithPassword({ email, password })` | none | Generic error text ("email or password is incorrect") so the form doesn't reveal which accounts exist. |
| Logout | `auth.signOut()` | `<SITE>/` | Also clears local drafts on a shared phone if the client chooses "Sign out and clear this phone" (Kai's design, still a privacy decision for Rowan). |
| Password recovery | `auth.resetPasswordForEmail(email, { redirectTo })`, then on return `auth.updateUser({ password })` | `<SITE>/auth/update-password` | Supabase does not reveal whether the account exists. |
| Continue with Google | `auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })` | `<SITE>/auth/callback` | The Google client ID and secret are entered by Rowan **in Supabase's provider settings** (not Netlify, not the repo). |

- Use the PKCE flow (the `@supabase/supabase-js` default for browser OAuth) and exchange the code on `/auth/callback`.
- iPhone: an email link opened in Safari signs in Safari, not the installed Home Screen app (separate storage). The password and Google flows avoid that. A 6-digit email code is an optional later addition (old Q12).
- Sessions: access tokens are short-lived and refreshed by supabase-js. Exact lifetimes are a Supabase setting and are left at their defaults.

## 3. Data model for access (migrations in `supabase/migrations/`)

| Object | Purpose |
|---|---|
| `public.profiles` | One row per `auth.users` row (`on delete cascade`). **`role`** is `client` (ordinary, the default) or `coach`. **`is_super_admin`** is a separate flag, default `false`. A partial unique index allows **at most one** super admin. |
| `private.handle_new_user()` trigger | Creates the profile with `role = 'client'`, hard-coded. User metadata can't set a role (tested). |
| Self-promotion guard | (1) Users get `UPDATE` on `display_name` only (column grant). (2) A trigger refuses any change to `role`, `is_super_admin` or `id` from `anon`/`authenticated`/`authenticator`/`service_role`. Owner SQL must also set a transaction-local flag, so an accidental UPDATE in the SQL editor is refused too. |
| `public.coach_assignments` | One coach per client. Only the super admin can create, change or remove assignments, **as themselves under RLS**, and only to a profile whose role is `coach`. |
| `public.items` | Client-generated UUID (D7), `visibility` `draft` (default) or `shared`. `shared_at` is set by the database. `media_path` must be exactly `{owner}/{item}/{file}`. **Retries:** create with `insert … on conflict (id) do nothing` (PostgREST `Prefer: resolution=ignore-duplicates`), and send later edits as separate PATCHes. A merge upsert isn't supported, so a stale outbox replay can't undo a newer share or unshare. The coach's review, agenda and follow-ups go in separate tables later. |
| `media` bucket (private) | Object path `{auth.uid()}/{item_uuid}/{file}` (written `media/{auth.uid()}/…`). |

**Super admin is not a data role.** `is_super_admin` gates the Agents console and coach-assignment management only. Reading a client's shared items needs `role = 'coach'` **and** an assignment row for that client. Rowan, as the one real coach, gets both through two separate owner steps (PART 2 and PART 3 of the manual script), and then assigns clients in the app.

### Who can read what (enforced by RLS, tested on the local mock)

| Data | Owner client | Assigned coach | Other client (same group) | Unrelated coach | Super admin flag alone | Anonymous |
|---|---|---|---|---|---|---|
| Unshared draft item | ✅ read/write | ❌ | ❌ | ❌ | ❌ | ❌ |
| Draft's media | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Shared item | ✅ read/write | ✅ read only | ❌ | ❌ | ❌ | ❌ |
| Shared item's media | ✅ | ✅ read only | ❌ | ❌ | ❌ | ❌ |
| Own profile | ✅ read, display name only | read (assigned clients) | ❌ | ❌ | read all profiles (to assign coaches) | ❌ |

Coach write-back (review status, agenda notes, follow-ups) comes later, at the schema step, behind the same assignment check.

## 4. Private storage access plan

See [private-storage-plan.md](private-storage-plan.md). In short: uploads, reads and **signed URLs are created with the user's own token**, so Storage checks the RLS policies above before it signs anything. Signed URLs are short-lived and are never stored, logged or sent to agents.

## 5. Every Agents / chat / Approve server request

Each Netlify function behind `/agents` (propose, chat, approve, status) runs this check **before doing anything else**, and repeats it on every call:

1. Read `Authorization: Bearer <access token>`. If it's missing, return **401**.
2. **Validate the token with Supabase Auth:** `GET {SUPABASE_URL}/auth/v1/user` with `apikey: SUPABASE_PUBLISHABLE_KEY` and the user's bearer token (what `supabase.auth.getUser(token)` does). A server round trip also catches signed-out or deleted users. If it fails, return **401**.
3. **Read the caller's own profile as the caller:** `GET {SUPABASE_URL}/rest/v1/profiles?id=eq.<user.id>&select=is_super_admin` with the same two headers. RLS returns only their own row. If `is_super_admin` isn't `true`, return **403** "not authorized".
4. Only then continue: the diff-hash, allowed-path, expected-version, rate-limit and idempotency rechecks from [agents-console-approval.md](agents-console-approval.md). Audit and rate-limit rows are written **as the super admin under RLS** (Arlo's later step), never with a privileged key.

A runnable example with negative cases is `knowledge/supabase-auth-engineer/examples/verify-super-admin.mjs`. The function refuses to start if the configured key looks like a secret key or a legacy `service_role` JWT.

**Class flow preserved:** a single super-admin approval, then the server rechecks auth, allowed paths, expected file version and rate limits, commits directly to `main`, and Netlify runs a production deploy (Deploy Previews off). There's no PR step and no second approval. The **GitHub token** stays a Netlify Functions-scope secret entered by Rowan. That's separate from the Supabase-key rule, and it's unchanged.

## 6. Paths that used to assume a privileged key (redesign notes, Proposed)

| Feature | Old assumption | Redesign (no Supabase secret key) | Owner of the later design |
|---|---|---|---|
| Coach role | `app_metadata.role` set with the admin API | `profiles.role`, changed only by owner manual SQL | Done in this step |
| Stripe webhook (later, test mode) | Function writes payment status with a service key | Option: a `private` security-definer function that verifies Stripe's HMAC signature **inside Postgres** against a webhook secret Rowan stores in Supabase Vault, then records the event idempotently. Exposed only through a narrow public wrapper. | Hollis + Vera (Ines reviews) |
| Reminder dispatcher (scheduled) | Function reads all users with a service key | Option A: in-app reminders computed on open, as the user. Option B: database-side scheduling (`pg_cron`) set up by Rowan as owner SQL. | Tess + Ines (Vera reviews) |
| Agents audit and rate limits | Service-key inserts | Inserts as the super admin under RLS | Arlo (Ines + Vera review) |

These are design options, not decisions. Each one goes through review at its own step.

## 7. Environment variables (names only; Rowan enters values)

| Name | Where | Secret? | Notes |
|---|---|---|---|
| `SUPABASE_URL` | Netlify: Builds + Functions | No | Public project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Netlify: Builds + Functions | **No** (don't mark it secret: it's meant to appear in the browser bundle, and marking it secret would make Netlify's secret scanning flag the build output) | `sb_publishable_…`. Browser-safe only because RLS is on everywhere. |
| `GITHUB_TOKEN` | Netlify: Functions, secret | Yes | Agents console only. Fine-grained, this repo only, Contents: write. **Unchanged.** |
| `ANTHROPIC_API_KEY` | Netlify: Functions, secret | Yes | Agents console only (code path, never client data). Spend limit is an owner decision. |

**There is no Supabase service-role, secret or admin variable.** If one ever appears in Netlify, that's a bug to report to Rowan.

**Browser build, same two names:** Vite only exposes `VITE_`-prefixed variables by default. Rather than renaming to `VITE_SUPABASE_*`, or widening `envPrefix` (which would expose every `SUPABASE_*` variable), `vite.config.ts` maps exactly these two names with `define` and fails the build if the key looks like a secret key. The example is `knowledge/supabase-auth-engineer/examples/vite-env-mapping.md`. Functions read the same two names from `process.env`.

## 8. One-time super-admin promotion

`supabase/manual/promote-super-admin.sql`, run by Rowan in her own Supabase SQL editor:
- **PART 1** is a read-only SELECT showing the candidate's auth user id, email-confirmed status, providers, `created_at` and current flags.
- **PART 2** is a separate transaction that refuses unless the pasted id and email match exactly one confirmed, active, non-anonymous user with a sign-in identity, and no super admin exists yet.
- **PART 3** is optional and separate: it gives the same verified account the coach role.
- **PART 4** is a read-only check.

## 9. What was and wasn't tested

| Check | Kind | Result |
|---|---|---|
| Migrations apply, and 89 RLS, storage, retry and promotion checks run | **Local mock DB** (PostgreSQL 16 plus a Supabase stand-in, `supabase/tests/run-local-mock.sh`) | See `supabase/tests/RESULTS.md` |
| Token check example, key guards, Vite mapping | Static and offline Node checks | See `knowledge/supabase-auth-engineer/examples/RESULTS.md` |
| Real Supabase project, real Storage API, signed URLs | **Not tested** | Needs account |
| Google OAuth, confirmation and recovery emails | **Not tested** | Needs account |
| iPhone and Android sign-in, including the installed app | **Not tested** | Needs device test |
