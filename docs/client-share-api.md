# Client → assigned coach: question + one photo + reply (API contract)

Status: **development only. The migration `supabase/migrations/20261211000100_assignment_bound_shares.sql` is NOT applied to any database.** It is verified against the local mock (`bash supabase/tests/run-local-mock.sh`, section 07), not real Supabase Auth or Storage. External delivery (email, push) stays off.

## Model (Q23, conservative pilot answer)
- Every coach assignment has a server-generated `grant_id`. It changes when the coach changes (A→B, B→A) and when an assignment is removed and re-added, even for the same coach. Callers can't choose, set or reuse it.
- A coach sees a client's question only through an explicit **share** addressed to that coach under the **current** `grant_id`. Nothing is inherited by a new, returning or re-added coach. The old `items.visibility = 'shared'` flag grants nothing any more (rows are kept).
- A share stores a snapshot of the question text and at most one exact photo path. Editing the item later doesn't change the share; re-sharing is a new explicit call.
- Media: the coach can read only the exact `media_path` of a live share addressed to them. No sibling files, drafts or other clients' files. While a share is unrevoked, the owner can't overwrite that file in place (withdraw first to replace it), so the coach sees what was previewed.

## Calls (Supabase JS, the user's own session; no service-role key)

### 1. Who am I assigned to?
`supabase.rpc('my_coach')` → `[{ grant_id: uuid, coach_label: text }]` or `[]` when unassigned.
`coach_label` is the coach's display name, or "Your coach". Show it with the share button ("Send to {coach_label}").

### 2. Prepare the item (client-owned, as today)
- `items` insert: `{ id: <client uuid>, kind: 'question' | 'photo' | …, body, media_path }`.
- Upload the photo to Storage bucket `media` at exactly `media_path` = `{owner uid}/{item id}/{file}`.
- Preview shows exactly the item text plus that one photo.

### 3. Send to that coach
`supabase.rpc('share_question', { p_item, p_expected_grant, p_media_path, p_request })` → share `uuid`
- `p_expected_grant`: the `grant_id` from step 1, as shown to the client.
- `p_media_path`: must be inside the client's own `{uid}/{item id}/` folder and equal the item's `media_path` exactly (null only when the item has no photo). The object must already exist, so a failed upload can't silently send text alone.
- `p_request`: a new uuid per send attempt; reuse it for **retries of the same attempt**.
- Errors (in the message): `stale_assignment` (coach changed: refetch step 1, ask again), `media_mismatch`, `media_missing` (retry the upload), `empty_share`, `already_shared` (already live with this coach), `request_reused`, `item_not_found` (not yours), `not_authenticated`.

### 4. Withdraw
`supabase.rpc('withdraw_share', { p_share })`. The coach immediately loses the question, the photo and the reply. Calling it twice is fine. The share row is kept, marked `revoked_at`. To send again, call `share_question` with a **new** `p_request`; the old request id never revives a withdrawn share.

### 5. Coach reply
`supabase.rpc('reply_to_share', { p_share, p_body })` → reply `uuid`. Only the share's recipient, while the share is live; 1 to 1000 characters; one reply per share. The same text retried returns the same reply; a different second reply gives `already_replied`.

### 6. Reading
- Client: `from('item_shares').select('*').eq('owner_id', uid)` (own shares, including withdrawn ones; check `revoked_at`); `from('share_replies').select('*')` (replies on own shares).
- Coach: `from('item_shares').select('*')` returns only live shares addressed to them under the current grant; `from('share_replies')` likewise. A signed Storage URL works only for a live share's exact `media_path`.

Table fields: `item_shares(id, item_id, owner_id, coach_id, grant_id, body, media_path, request_id, shared_at, revoked_at)`; `share_replies(id, share_id, coach_id, body, created_at)`. No direct insert, update or delete on either table; use the RPCs.

## Denied (tested in sections 03, 04, 06, 07)
Anonymous users; other clients; unrelated coaches; a super admin with no current assignment; a previous, returning or re-added coach without a fresh share; group members; private drafts; sibling files; a client replying as the coach; direct table writes; setting `grant_id` directly.

## Known limits (not proven here)
- Real Supabase Auth (JWT claims) and the Storage API (signed URLs, upload behaviour) are mocked locally; only RLS and SQL behaviour are tested.
- A withdrawn share's photo may still be cached on the coach's device once it was viewed; the server stops serving it.
- The client keeps reading the coach's reply on a share they withdrew (their own record).
- Retention, backups and deletion schedules are not defined yet (Ellis's open question). Offline retry belongs to the UI (reuse `p_request`).

## Review
Vera (`security-engineer`, native, read-only) on 2026-12-11: pass, no blocking findings. Both notes were applied: an explicit own-folder prefix check in `share_question`, and an overwrite lock on shared photos (with tests).
