# Platform constraints for architecture

All retrieved **2026-12-10**.

| Constraint | Design consequence | Source |
|---|---|---|
| Function limits: sync 60 s, scheduled 30 s, background 15 min, buffered payload 6 MB | Media goes direct to storage. Long AI work goes to background functions. | https://docs.netlify.com/build/functions/configuration/ |
| Scheduled functions run only on published deploys and can't be invoked by URL | Keep dispatcher logic in a plain, testable module | https://docs.netlify.com/build/functions/scheduled-functions/ |
| Private buckets: every operation is under RLS, signed URLs expire | Bucket `media`, object `{owner uid}/{item_uuid}/…`. Owner RLS by folder. Assigned coach reads shared items' objects only (Step 11). | https://supabase.com/docs/guides/storage/buckets/fundamentals |
| TUS resumable uploads, with signed upload tokens via `x-signature` | Resumable form videos, no duplicates | https://supabase.com/docs/guides/storage/uploads/resumable-uploads |
| Passwordless email with PKCE | Installed iOS app has separate storage, so prefer the 6-digit code | https://supabase.com/docs/guides/auth/auth-email-passwordless |
| Background Sync is Chromium-only | The outbox retries on open, `online` and user tap | https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API |
| OFF v3 is current, v2 deprecated. 15 product reads/min/IP. | Caching proxy function | https://openfoodfacts.github.io/openfoodfacts-server/api/ |

Project ADRs live in `docs/decisions.md`. D4 (stack) is still **Proposed**.
