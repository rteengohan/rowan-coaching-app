---
name: supabase-rls-storage
description: "Use for any database table, storage bucket, role check or group-privacy question: Supabase RLS, private buckets, signed URLs, resumable uploads."
---

# Supabase RLS and private storage

- RLS is **on for every table**. Clients use `owner_id = auth.uid()`. Coach access comes from a server-set claim (`app_metadata.role = 'coach'`), never from the demo switch.
- **Group isolation:** membership grants group-level rows (schedule, announcements) only, never other members' items, logs, weigh-ins, media or billing.
- **Private buckets:** every operation is subject to RLS on `storage.objects`. Playback uses `createSignedUrl(path, seconds)`. Uploads use `createSignedUploadUrl` or TUS resumable uploads.
- The anon/publishable key is browser-safe only because of RLS. The service-role/secret key lives only in Netlify Functions.
- Every policy gets a positive and a **negative** test (client A can't read client B; group member X can't read member Y).
- Docs: https://supabase.com/docs/guides/storage/buckets/fundamentals · https://supabase.com/docs/guides/storage/uploads/resumable-uploads · https://supabase.com/docs/guides/auth/auth-email-passwordless (retrieved 2026-12-10)
