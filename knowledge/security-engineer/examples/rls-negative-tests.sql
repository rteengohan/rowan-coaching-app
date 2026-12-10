-- Worked example. UPDATED in Step 11 (2026-12-10): the runnable suite is supabase/tests/ (LOCAL MOCK,
-- not real Supabase), 83 checks, run with `bash supabase/tests/run-local-mock.sh`. This file shows the
-- pattern only. Fictional users. Roles come from public.profiles (no app_metadata claim, no privileged key).
-- Impersonate a user the way the Supabase Data API does: role `authenticated` + request.jwt.claims.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';
-- group member B must not see client A's items, draft or shared
select count(*) = 0 as b_cannot_read_a_items from public.items
 where owner_id = '00000000-0000-4000-8000-00000000000a';
-- ... nor A's media objects
select count(*) = 0 as b_cannot_read_a_media from storage.objects
 where bucket_id = 'media' and name like '00000000-0000-4000-8000-00000000000a/%';
rollback;

begin;
set local role authenticated;
-- a coach assigned to A sees A's SHARED items only, never the unshared draft
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select count(*) = 0 as coach_cannot_read_draft from public.items
 where owner_id = '00000000-0000-4000-8000-00000000000a' and visibility = 'draft';
rollback;

begin;
set local role authenticated;
-- a user can never promote themself (column grant + guard trigger)
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
update public.profiles set is_super_admin = true where id = auth.uid();  -- expected: ERROR 42501
rollback;
