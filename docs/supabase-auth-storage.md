# Supabase Auth and private storage

*Checked 2026-12-10 · The Supabase authentication specialist is added to the roster in Step 11.*

## Auth

- **Passwordless email** (magic link or one-time code) with `signInWithOtp`. Use the **PKCE flow**, and edit the email template to send a token hash ([passwordless guide](https://supabase.com/docs/guides/auth/auth-email-passwordless), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)). This fits a PWA because there's no password to forget between sets.
- **Roles:** `client` and `coach`. The coach role is set **server-side** (for example in `app_metadata`, which users can't edit) and is never inferred from the demo switch.
- **Keys:** the anon/publishable key is safe in the browser *only because* RLS is on every table. The service-role/secret key lives only in Netlify Functions.
- iOS: the installed app has separate storage from Safari, so a magic link opened in Safari signs in Safari, not the Home Screen app. Prefer the **6-digit code** on iOS (see [pwa-install-offline.md](pwa-install-offline.md)).

## Row-level security (every table)

- `client` rows: `owner_id = auth.uid()`.
- Coach access: `is_coach()` checks the JWT claim. Rowan is the only coach.
- **Group isolation:** group membership grants access to group-level data (the schedule, shared announcements) and **never** to other members' items, logs, weigh-ins, media or billing. Write explicit cross-member denial tests.

## Private storage

- Buckets are **Private**: every operation passes through RLS policies on `storage.objects`, and downloads need the user's JWT or a **signed URL** that expires ([buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals), [serving](https://supabase.com/docs/guides/storage/serving/downloads)).
- Path convention: `media/{client_id}/{item_uuid}/{file}`. A policy lets a client insert and read under their own `client_id`, and lets the coach read all.
- Playback uses short-lived `createSignedUrl(path, seconds)`.
- **Uploads:** `createSignedUploadUrl` (needs `insert` on objects) or **resumable TUS uploads**, which also accept a signed upload token in `x-signature` ([resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)). TUS resumes interrupted form videos, and a deterministic path keyed by item UUID prevents duplicates.
- Demo mode never touches Supabase. Fictional sample media ships as static assets.
