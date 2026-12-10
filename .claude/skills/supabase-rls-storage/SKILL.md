---
name: supabase-rls-storage
description: "Use for any database table, storage bucket, role check or group-privacy question: Supabase RLS, private buckets, signed URLs, resumable uploads, coach-assignment and shared-item access."
---

# Supabase RLS and private storage

- RLS is **on for every table**. Clients use `owner_id = auth.uid()`.
- **Coach access is narrow:** a coach reads only items a client has **deliberately shared**, and only for clients **assigned** to them (`role = 'coach'` in `public.profiles` plus a `coach_assignments` row). Unshared drafts stay owner-only, even from the coach. The `is_super_admin` flag grants no client data. Roles live in `public.profiles` and change only through owner manual SQL, never through `app_metadata` or the demo switch.
- **Group isolation:** membership grants group-level rows (schedule, announcements) only, never other members' items, logs, weigh-ins, media or billing.
- **Private buckets:** every operation is subject to RLS on `storage.objects`. Path `{auth.uid()}/{item_uuid}/{file}`. The owner gets their own folder, and the assigned coach gets read access to shared items' objects only.
- **Signed URLs** (`createSignedUrl(path, seconds)`, short expiry) are created **only with the user's own token**, so Storage checks the read policy first. Never store, log or pass them to agents. Uploads use `createSignedUploadUrl` or TUS resumable uploads, also with the user's token.
- **Keys:** only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` + the user's access token. The publishable key is browser-safe only because of RLS. **No service-role, secret or admin key anywhere** (Netlify, runtime, client, tests, examples). Functions forward the user's token. Privileged needs are redesigned as `private`-schema security-definer functions with tight checks, or as owner-only manual SQL.
- Plans: `docs/login-plan.md`, `docs/private-storage-plan.md`. Local-mock tests: `supabase/tests/`.
- Every policy gets a positive and a **negative** test (client A can't read client B; group member X can't read member Y).
- Docs: https://supabase.com/docs/guides/storage/buckets/fundamentals · https://supabase.com/docs/guides/storage/uploads/resumable-uploads · https://supabase.com/docs/guides/storage/security/access-control · https://supabase.com/docs/guides/api/api-keys (retrieved 2026-12-10; Step 11 sources in `knowledge/supabase-auth-engineer/docs/`)
