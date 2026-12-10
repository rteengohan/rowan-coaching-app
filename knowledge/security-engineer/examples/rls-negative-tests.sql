-- Worked example (NOT RUN: requires a local Supabase/Postgres). Negative RLS tests with fictional users.
-- Pattern: impersonate a user via request.jwt.claims, then assert they see nothing they shouldn't.
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","app_metadata":{"role":"client"}}';
-- client A must not see client B's items
select count(*) = 0 as a_cannot_read_b from public.items where client_id = '00000000-0000-4000-8000-00000000000b';
-- group member A must not see member B's weigh-ins even though both are in group G
select count(*) = 0 as no_cross_member_weighins from public.weigh_ins where client_id <> '00000000-0000-4000-8000-00000000000a';
-- the demo switch can't grant coach: a client JWT can't read coach-only payment notes
select count(*) = 0 as client_cannot_read_coach_notes from public.payment_reviews;
rollback;
