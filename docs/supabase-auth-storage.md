# Supabase Auth and private storage

*Checked 2026-12-10 · Updated in Step 11 (2026-12-10): the sign-in design, keys and coach access below now follow [login-plan.md](login-plan.md) and [private-storage-plan.md](private-storage-plan.md). The Supabase authentication specialist is Odile (`supabase-auth-engineer`).*

## Auth

- **Sign-in (Step 11):** email sign-up with **Confirm email ON**, password login, logout, password recovery, and **Continue with Google**. Flows and redirects: [login-plan.md](login-plan.md). Passwordless email (magic link or 6-digit code via `signInWithOtp`, PKCE) is an optional later addition ([passwordless guide](https://supabase.com/docs/guides/auth/auth-email-passwordless)). On iOS, prefer a code over a link, because a link opened in Safari signs in Safari, not the installed app.
- **Roles:** `public.profiles.role` is `client` (default) or `coach`. `public.profiles.is_super_admin` is a separate flag (at most one). Users can't change either. Only the owner's manual SQL can (`supabase/manual/promote-super-admin.sql`). We don't use `app_metadata`, because writing it needs a privileged key. Roles are never inferred from the demo switch.
- **Keys:** the app uses only **`SUPABASE_URL`** and **`SUPABASE_PUBLISHABLE_KEY`** plus the signed-in user's own access token. The publishable key is safe in the browser *only because* RLS is on every table and bucket. **No service-role, secret or admin key exists anywhere** (Netlify, runtime, client, tests or examples). Server functions forward the user's token, so RLS applies.

## Row-level security (every table)

- `client` rows: `owner_id = auth.uid()`.
- Coach access: only to items a client has **deliberately shared**, and only for clients **assigned** to that coach (`private.is_assigned_coach()`, which needs `role = 'coach'` plus a `coach_assignments` row). Unshared drafts are never visible to the coach. The super-admin flag on its own grants no client data.
- **Group isolation:** group membership grants access to group-level data (the schedule, shared announcements) and **never** to other members' items, logs, weigh-ins, media or billing. Write explicit cross-member denial tests.

## Private storage

- Buckets are **Private**: every operation passes through RLS policies on `storage.objects`, and downloads need the user's JWT or a **signed URL** that expires ([buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), [serving](https://supabase.com/docs/guides/storage/serving/downloads)).
- Path convention: bucket `media`, object `{auth.uid()}/{item_uuid}/{file}`. The owner may insert, read, overwrite and delete in their own folder. The **assigned coach may read only objects under an item the client has shared**. Nobody else can read anything. The full plan is in [private-storage-plan.md](private-storage-plan.md).
- Playback uses short-lived `createSignedUrl(path, seconds)`, **created with the user's own token**, so Storage checks the read policy before signing. Signed URLs are never stored, logged or given to agents.
- **Uploads:** `createSignedUploadUrl` (needs `insert` on objects) or **resumable TUS uploads**, which also accept a signed upload token in `x-signature` ([resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)). TUS resumes interrupted form videos, and a deterministic path keyed by item UUID prevents duplicates.
- Demo mode never touches Supabase. Fictional sample media ships as static assets.
