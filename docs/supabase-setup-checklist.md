# Supabase setup checklist for Rowan (owner actions only)

*Written 2026-12-10 (Step 11). **Every item is an owner action.** Agents did none of them and will do none of them unless you ask in a later step. Use placeholders as shown. Never paste real values, emails or IDs into the repo, chat, agent prompts or screenshots.*

**Status of everything below: Needs account.**

## A. Project

- [ ] **Owner:** create a **dedicated** Supabase project for this app (separate from any other class project). Choosing a paid plan is your cost decision. The free tier is enough for the class build.
- [ ] **Owner:** in *Project Settings → API Keys*, note the **Project URL** and the **publishable key** (`sb_publishable_…`). **Do not create a secret key.** Nothing in this design uses one.
- [ ] **Owner:** in *Data API settings*, check that only `public` is under **Exposed schemas**. The `private` schema must **not** be exposed.

## B. Auth URL configuration (*Authentication → URL Configuration*)

- [ ] **Site URL:** `https://<your-production-site>.netlify.app` (placeholder until the Netlify project exists, Q2).
- [ ] **Redirect URLs** (exact paths in production, per Supabase's recommendation):
  - `https://<your-production-site>.netlify.app/auth/callback` (Google)
  - `https://<your-production-site>.netlify.app/auth/confirmed` (email confirmation)
  - `https://<your-production-site>.netlify.app/auth/update-password` (password recovery)
  - `http://localhost:5173/**` (local development only)
  - No Deploy Preview wildcard: Deploy Previews are off (D21).

## C. Email sign-up, login and recovery (*Authentication → Sign In / Providers → Email*)

- [ ] **Owner:** keep **Email** enabled and **Confirm email ON**. This is required, because the promotion script trusts "email confirmed".
- [ ] **Owner:** password recovery uses the redirect above. The default Supabase email sender is fine for class testing, but it's rate-limited and not meant for production. A custom SMTP or email provider is a later decision (Q5). Live email beyond testing stays off.
- [ ] **Owner:** decide whether open sign-up stays on after the class demo (see open questions).

## D. Continue with Google

- [ ] **Owner:** in Google Cloud Console, create an OAuth client (type: Web application) in a project you control.
- [ ] **Owner:** **Authorized redirect URI** = the callback URL Supabase shows in *Authentication → Sign In / Providers → Google*. Its usual form is `https://<project-ref>.supabase.co/auth/v1/callback`, but copy the exact value from the dashboard. (Supabase's Google guide couldn't be fetched this session, so that form is from memory and unverified.)
- [ ] **Owner:** **Authorized JavaScript origins** = your production site URL and `http://localhost:5173`.
- [ ] **Owner:** paste the Google **Client ID** and **Client secret** into **Supabase's** Google provider settings. They don't go in Netlify or the repo.
- [ ] **Owner:** the OAuth consent screen stays in **Testing**, with only your fictional or class test Google accounts listed as test users.

## E. Database

- [ ] **Owner:** apply the three migrations in `supabase/migrations/` in filename order (SQL editor, or the Supabase CLI linked to the project).
- [ ] **Owner:** sign up once with a **fictional test account** and check that a `profiles` row appears with `role = client` and `is_super_admin = false`. If sign-up fails with "Database error saving new user", stop and tell the team (the trigger is the likely cause).

## F. One-time super-admin promotion (manual)

- [ ] **Owner:** sign up with the account that will be the super admin and confirm its email (or use Google).
- [ ] **Owner:** in your SQL editor, run **PART 1** of `supabase/manual/promote-super-admin.sql` with that email. Check that you get exactly one row, `email_confirmed = true` and `existing_super_admins = 0`.
- [ ] **Owner:** run **PART 2** with the pasted `auth_user_id` and email.
- [ ] **Owner (optional):** run **PART 3** to give the same account the coach role, then **PART 4** to check.
- [ ] Don't screenshot or share the results: they show a real email address.

## G. Allowed test users

- [ ] **Owner:** use fictional or class test accounts only (for example addresses you control at a reserved or test domain). No real clients in the class build.

## H. Netlify environment variables (names only; enter values in Netlify, Q2)

| Name | Scopes | Mark as secret? |
|---|---|---|
| `SUPABASE_URL` | Builds, Functions | No |
| `SUPABASE_PUBLISHABLE_KEY` | Builds, Functions | **No** (it's public by design and appears in the browser bundle) |
| `GITHUB_TOKEN` | Functions | Yes (Agents console, unchanged) |
| `ANTHROPIC_API_KEY` | Functions | Yes (after you set a spend limit) |

**Never add** a Supabase service-role, secret or admin key, or any `VITE_SUPABASE_*` / `*_ANON_KEY` variable.
