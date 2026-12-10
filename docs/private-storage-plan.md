# Private storage access plan (Step 11)

*Written 2026-12-10. Policies are in `supabase/migrations/20261210000300_private_media_storage.sql`. Sources: Supabase Storage access-control, downloads and resumable-upload guides (docs source retrieved 2026-12-10, see `knowledge/supabase-auth-engineer/docs/supabase-auth-sources.md`).*

**Status:** Needs account. The policies are tested on a **local mock** only, not on real Supabase Storage.

## Bucket and paths

- One **private** bucket, `media` (`public = false`). There are no public URLs.
- Object name: `{auth.uid()}/{item_uuid}/{file}`. The first folder is the owner's user id, the second is the item's client-generated UUID (D7). Retries reuse the same path, so they can't create duplicates.
- Uploads into any other folder shape are refused, as is an upload whose first folder isn't the uploader's id.

## Who can do what (RLS on `storage.objects`)

| Action | Owner client | Assigned coach | Anyone else (other client, unrelated coach, super-admin flag alone, anonymous) |
|---|---|---|---|
| Upload (insert) | Own folder only | ❌ | ❌ |
| Overwrite (TUS resume or upsert) | Own folder only | ❌ | ❌ |
| Read, list, create a signed URL | Own folder | **Only** objects under a **shared** item of a client assigned to them | ❌ |
| Delete | Own folder (current default, Q8 open) | ❌ | ❌ |

The coach check is `private.coach_can_read_media(name)`: the path must be `{owner uuid}/{item uuid}/…`, the item row must exist with that owner and `visibility = 'shared'`, and the caller must be that owner's assigned coach with `role = 'coach'`. Un-sharing an item, or removing the assignment, removes the coach's read access straight away (tested on the local mock).

## Signed URLs: the rules

1. **Created only with the user's own access token**, from the browser or from a function that forwards the user's token. Supabase checks the `select` policy when it creates the URL. The docs say a signed URL "skips the policy check because Storage checked the policies when it created the URL." With no privileged key in the system, there's no way to mint a URL that bypasses these policies.
2. **Short expiry.** The proposed default is 120 seconds for playback. Vera confirms the number at the media step.
3. A signed URL works for **anyone who holds it until it expires**. So signed URLs are never stored in the database, never logged, never put in notifications or emails, and never passed to Claude or any agent.
4. Un-sharing or unassigning stops **new** URLs at once. An already-issued URL keeps working until it expires, which is the reason for the short expiry.
5. Uploads use resumable TUS or `createSignedUploadUrl` with the user's token. Both are checked against the insert policy above.

## Not decided here (owner decisions, see `open-questions.md`)

- Media retention and client deletion (Q8)
- The video provider for live calls (Q4). Recorded calls, if any, follow this same bucket and path rules.
- File size and type limits on the bucket. Nothing is set until the capture step.
