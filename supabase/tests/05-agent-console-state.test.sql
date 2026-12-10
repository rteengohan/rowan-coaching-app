-- LOCAL MOCK ONLY (not real Supabase). Agents-console durable state (migration 0400).
-- R is the super admin (promoted earlier); A is an ordinary client. Fictional ids only.
\set P1 '20000000-0000-4000-8000-0000000000e1'

-- ---- anon: nothing
set role anon;
select rowan_test.throws($$insert into public.agent_console_proposals (id, status, data) values ('20000000-0000-4000-8000-0000000000e8', 'pending', '{}')$$, 'anon cannot create a proposal');
reset role;

-- ---- A (not a super admin): no reads, no writes
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.throws($$insert into public.agent_console_proposals (id, status, data) values ('20000000-0000-4000-8000-0000000000e9', 'pending', '{}')$$, 'non-super-admin cannot create a proposal');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, proposal_id, state) values ('key-aaaaaaaaaaaaaaaa', '20000000-0000-4000-8000-0000000000e9', 'in_progress')$$, 'non-super-admin cannot claim an idempotency key');
select rowan_test.throws($$insert into public.agent_console_events (kind) values ('approve')$$, 'non-super-admin cannot record events');
reset role;

-- ---- R (super admin): create, atomic transition, idempotency, append-only audit
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.lives($$insert into public.agent_console_proposals (id, status, data) values ('20000000-0000-4000-8000-0000000000e1', 'pending', '{"status":"pending","after":"x"}')$$, 'super admin creates a proposal');
select rowan_test.throws($$insert into public.agent_console_proposals (id, status, data) values ('20000000-0000-4000-8000-0000000000e1', 'pending', '{}')$$, 'a duplicate proposal id is refused');
select rowan_test.ok(rowan_test.affected($$update public.agent_console_proposals set status = 'approving', data = data || '{"status":"approving"}' where id = '20000000-0000-4000-8000-0000000000e1' and status = 'pending'$$) = 1, 'first pending->approving transition wins');
select rowan_test.ok(rowan_test.affected($$update public.agent_console_proposals set status = 'approving', data = data || '{"status":"approving"}' where id = '20000000-0000-4000-8000-0000000000e1' and status = 'pending'$$) = 0, 'a second pending->approving transition matches nothing');
select rowan_test.throws($$update public.agent_console_proposals set created_by = '00000000-0000-4000-8000-00000000000a' where id = '20000000-0000-4000-8000-0000000000e1'$$, 'the creator cannot be reassigned to another user');
select rowan_test.throws($$update public.agent_console_proposals set status = 'rejected', data = data || '{"status":"rejected"}' where id = '20000000-0000-4000-8000-0000000000e1'$$, 'an illegal transition (approving -> rejected) is refused');
select rowan_test.throws($$update public.agent_console_proposals set data = data || '{"after":"tampered"}' where id = '20000000-0000-4000-8000-0000000000e1'$$, 'proposal content cannot be changed after creation');
select rowan_test.lives($$insert into public.agent_console_idempotency (key, proposal_id, state) values ('key-bbbbbbbbbbbbbbbb', '20000000-0000-4000-8000-0000000000e1', 'in_progress')$$, 'super admin claims an idempotency key');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, proposal_id, state) values ('key-bbbbbbbbbbbbbbbb', '20000000-0000-4000-8000-0000000000e1', 'in_progress')$$, 'the same idempotency key cannot be claimed twice');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, proposal_id, state) values ('bad key', '20000000-0000-4000-8000-0000000000e1', 'in_progress')$$, 'malformed idempotency keys are refused');
select rowan_test.lives($$insert into public.agent_console_audit (at, action, outcome) values (now(), 'approve', 'ok')$$, 'super admin appends an audit row');
select rowan_test.throws($$delete from public.agent_console_audit$$, 'audit rows cannot be deleted');
select rowan_test.throws($$update public.agent_console_audit set outcome = 'x'$$, 'audit rows cannot be changed');
select rowan_test.throws($$delete from public.agent_console_events$$, 'rate-limit events cannot be deleted');
select rowan_test.throws($$delete from public.agent_console_spend$$, 'spend rows cannot be deleted');
select rowan_test.throws($$insert into public.agent_console_spend (day, usd) values (current_date, -1)$$, 'negative spend is refused');
-- Draft slots (Steps 13-15): the server sends exactly this row with the super admin's own token.
select rowan_test.lives($$insert into public.agent_console_idempotency (key, user_id, proposal_id, state, response_status, response_body) values ('draftslot-2026-12-11-1', '00000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-0000000000f1', 'done', 0, '{"kind":"draft_slot"}')$$, 'super admin claims draft slot 1 under the deployed RLS');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, user_id, proposal_id, state, response_status, response_body) values ('draftslot-2026-12-11-1', '00000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-0000000000f2', 'done', 0, '{}')$$, 'the same draft slot cannot be claimed twice');
select rowan_test.ok(rowan_test.affected($$delete from public.agent_console_idempotency where key = 'draftslot-2026-12-11-1'$$) = 0, 'a used (done) draft slot cannot be deleted');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, user_id, proposal_id, state) values ('draftslot-2026-12-11-2', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-0000000000f3', 'done')$$, 'a slot cannot be claimed in another user''s name');
reset role;

-- ---- A again: still cannot read what R wrote
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.agent_console_proposals) = 0, 'non-super-admin sees no proposals');
select rowan_test.ok((select count(*) from public.agent_console_audit) = 0, 'non-super-admin sees no audit rows');
select rowan_test.throws($$insert into public.agent_console_idempotency (key, proposal_id, state) values ('draftslot-2026-12-11-2', '20000000-0000-4000-8000-0000000000f4', 'done')$$, 'a non-super-admin cannot claim a draft slot');
reset role;

set role anon;
select rowan_test.throws($$select * from public.agent_console_audit$$, 'anon has no privilege on the audit table');
reset role;
