-- LOCAL MOCK ONLY (not real Supabase). Explicit, assignment-bound shares (migration 20261211000100).
-- A, B: clients. R: super admin with the coach role. K: another coach. Synthetic ids only.
-- Entering this section: R is assigned to A (section 06).
\set A  '00000000-0000-4000-8000-00000000000a'
\set B  '00000000-0000-4000-8000-00000000000b'
\set R  '00000000-0000-4000-8000-00000000000c'
\set K  '00000000-0000-4000-8000-00000000000f'
\set Q1 '30000000-0000-4000-8000-0000000000a1'
\set Q2 '30000000-0000-4000-8000-0000000000a2'
\set D7 '30000000-0000-4000-8000-0000000000a3'
\set P1 '00000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-0000000000a1/photo.jpg'
\set P1X '00000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-0000000000a1/other.jpg'
\set P2 '00000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-0000000000a2/photo.jpg'
\set PD '00000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-0000000000a3/photo.jpg'

-- ---- Client A prepares items (owner reads own items as before)
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
insert into public.items (id, kind, body, media_path) values
  (:'Q1', 'question', 'Is my squat depth OK? (synthetic)', :'P1'),
  (:'Q2', 'question', 'Photo that never uploaded (synthetic)', :'P2'),
  (:'D7', 'question', 'Private draft (synthetic)', :'PD');
insert into storage.objects (bucket_id, name, owner_id) values ('media', :'P1', auth.uid()::text), ('media', :'P1X', auth.uid()::text), ('media', :'PD', auth.uid()::text);
select rowan_test.ok((select count(*) from public.items where id in (:'Q1', :'Q2', :'D7')) = 3, 'owner reads own items');
select rowan_test.ok((select count(*) from public.my_coach()) = 1, 'client sees exactly one current coach');
select rowan_test.ok((select coach_label from public.my_coach()) <> '', 'client gets a minimal coach label');
select grant_id as g1 from public.my_coach() \gset

-- Rejections before any share exists
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', gen_random_uuid(), :'P1', gen_random_uuid()), 'stale or wrong expected assignment is refused');
select rowan_test.throws(format('select public.share_question(%L, %L, null, %L)', :'Q1', :'g1', gen_random_uuid()), 'text alone is refused when the item has a selected photo');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1X', gen_random_uuid()), 'a sibling path is refused (exact path only)');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q2', :'g1', :'P2', gen_random_uuid()), 'a photo whose upload is missing is refused');
select rowan_test.throws('select public.share_question(gen_random_uuid(), gen_random_uuid(), null, null)', 'a missing request id is refused');

-- The share
select public.share_question(:'Q1', :'g1', :'P1', '40000000-0000-4000-8000-000000000001') as s1 \gset
select rowan_test.ok(public.share_question(:'Q1', :'g1', :'P1', '40000000-0000-4000-8000-000000000001') = :'s1'::uuid, 'retrying the same request returns the same share');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1', gen_random_uuid()), 'an unintended second share of the same item is refused');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'D7', :'g1', :'PD', '40000000-0000-4000-8000-000000000001'), 'reusing a request id for another item is refused');
select rowan_test.ok((select count(*) from public.item_shares where id = :'s1' and coach_id = :'R' and grant_id = :'g1') = 1, 'the share is bound to the current coach and grant');
select rowan_test.throws(format('insert into public.item_shares (item_id, owner_id, coach_id, grant_id, request_id) values (%L, %L, %L, %L, gen_random_uuid())', :'D7', :'A', :'R', :'g1'), 'no direct inserts into shares');
-- While shared, the photo can't be overwritten in place (the coach sees what was previewed).
select rowan_test.ok(rowan_test.affected(format('update storage.objects set owner_id = owner_id where name = %L', :'P1')) = 0, 'a shared photo cannot be overwritten while the share is live');
select rowan_test.ok(rowan_test.affected(format('update storage.objects set owner_id = owner_id where name = %L', :'P1X')) = 1, 'an unshared own file can still be updated');
-- A later edit changes the item, not the shared snapshot
update public.items set body = 'Edited after sharing (synthetic)' where id = :'Q1';
reset role;

-- ---- Client B cannot share or read A's material
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1', gen_random_uuid()), 'another client cannot share A''s item');
select rowan_test.ok((select count(*) from public.item_shares where owner_id = :'A') = 0, 'another client sees none of A''s shares');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 0, 'another client cannot read A''s shared photo');
reset role;

-- ---- Coach R (recipient)
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.item_shares where id = :'s1') = 1, 'the recipient coach reads the share');
select rowan_test.ok((select body from public.item_shares where id = :'s1') = 'Is my squat depth OK? (synthetic)', 'the coach sees the snapshot, not later edits');
select rowan_test.ok((select count(*) from public.items where owner_id = :'A') = 0, 'no direct item access for the coach (old path retired)');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 1, 'the coach reads the exact shared photo');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1X') = 0, 'the coach cannot read a sibling file');
select rowan_test.ok((select count(*) from storage.objects where name = :'PD') = 0, 'the coach cannot read a private draft''s photo');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1', gen_random_uuid()), 'the coach cannot share on the client''s behalf');
select public.reply_to_share(:'s1', 'Depth looks good. Keep the chest up. (synthetic)') as r1 \gset
select rowan_test.ok(public.reply_to_share(:'s1', 'Depth looks good. Keep the chest up. (synthetic)') = :'r1'::uuid, 'retrying the same reply returns the same reply');
select rowan_test.throws(format('select public.reply_to_share(%L, %L)', :'s1', 'A different second reply'), 'a second, different reply is refused');
select rowan_test.throws(format('insert into public.share_replies (share_id, coach_id, body) values (%L, %L, %L)', :'s1', :'R', 'x'), 'no direct inserts into replies');
reset role;

-- ---- Unrelated coach K, anonymous
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000f","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.item_shares where owner_id = :'A') = 0, 'an unrelated coach sees none of A''s shares');
select rowan_test.ok((select count(*) from public.share_replies) = 0, 'an unrelated coach sees no replies');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 0, 'an unrelated coach cannot read the photo');
select rowan_test.throws(format('select public.reply_to_share(%L, %L)', :'s1', 'Impersonated reply'), 'an unrelated coach cannot reply');
reset role;
set role anon;
select rowan_test.throws('select count(*) from public.item_shares', 'anonymous has no access to shares');
select rowan_test.throws('select * from public.my_coach()', 'anonymous cannot call the API');
reset role;

-- ---- Client A reads the reply; a client cannot reply as the coach
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.share_replies where share_id = :'s1') = 1, 'the client reads the coach reply');
select rowan_test.throws(format('select public.reply_to_share(%L, %L)', :'s1', 'Pretending to be the coach'), 'the client cannot reply as the coach');
-- Withdraw: the coach loses question, photo and reply
select public.withdraw_share(:'s1');
select rowan_test.lives(format('select public.withdraw_share(%L)', :'s1'), 'withdrawing twice is a no-op');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.item_shares where id = :'s1') = 0, 'after withdrawal the coach loses the question');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 0, 'after withdrawal the coach loses the photo');
select rowan_test.ok((select count(*) from public.share_replies) = 0, 'after withdrawal the coach loses the reply');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1', '40000000-0000-4000-8000-000000000001'), 'a withdrawn share is not revived by retrying its request');
select rowan_test.ok((select count(*) from public.items where id = :'Q1') = 1, 'the client keeps the item after withdrawal (nothing destroyed)');
select rowan_test.ok(rowan_test.affected(format('update storage.objects set owner_id = owner_id where name = %L', :'P1')) = 1, 'after withdrawal the owner can replace the photo again');
-- Edited item: an explicit new share is needed and carries the edited snapshot.
select public.share_question(:'Q1', :'g1', :'P1', '40000000-0000-4000-8000-000000000002') as s2 \gset
reset role;

-- ---- Reassignment A -> K: new grant, nothing inherited
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok(rowan_test.affected(format('update public.coach_assignments set coach_id = %L where client_id = %L', :'K', :'A')) = 1, 'super admin reassigns A to coach K');
select rowan_test.ok((select count(*) from public.item_shares) = 0, 'the previous coach (super admin only now) loses every share');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 0, 'the previous coach loses the photo');
select rowan_test.throws(format('update public.coach_assignments set grant_id = gen_random_uuid() where client_id = %L', :'A'), 'grant ids cannot be set directly');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000f","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.item_shares where owner_id = :'A') = 0, 'the new coach does not inherit earlier shares');
select rowan_test.ok((select count(*) from public.share_replies) = 0, 'the new coach cannot see an earlier coach''s reply');
select rowan_test.ok((select count(*) from storage.objects where name = :'P1') = 0, 'the new coach cannot read earlier shared media');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select grant_id as g2 from public.my_coach() \gset
select rowan_test.ok(:'g2'::uuid <> :'g1'::uuid, 'reassignment A->K produces a new grant');
select rowan_test.throws(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g1', :'P1', gen_random_uuid()), 'a share against the old grant is refused (stale)');
select rowan_test.lives(format('select public.share_question(%L, %L, %L, %L)', :'Q1', :'g2', :'P1', gen_random_uuid()), 'a fresh explicit share to the new coach works');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000f","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.item_shares where owner_id = :'A') = 1, 'the new coach sees only the fresh share');
reset role;

-- ---- Back K -> R, then remove and re-add R: each a new grant, nothing regained
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok(rowan_test.affected(format('update public.coach_assignments set coach_id = %L where client_id = %L', :'R', :'A')) = 1, 'super admin moves A back to R');
select grant_id as g3 from public.coach_assignments where client_id = :'A' \gset
select rowan_test.ok(:'g3'::uuid not in (:'g1'::uuid, :'g2'::uuid), 'moving back K->R produces a new grant');
select rowan_test.ok((select count(*) from public.item_shares) = 0, 'returning coach R does not regain the earlier share');
select rowan_test.ok(rowan_test.affected(format('delete from public.coach_assignments where client_id = %L', :'A')) = 1, 'super admin removes the assignment');
select rowan_test.lives(format('insert into public.coach_assignments (client_id, coach_id, grant_id) values (%L, %L, %L)', :'A', :'R', :'g1'), 'super admin re-adds R (trying to reuse an old grant id)');
select grant_id as g4 from public.coach_assignments where client_id = :'A' \gset
select rowan_test.ok(:'g4'::uuid not in (:'g1'::uuid, :'g2'::uuid, :'g3'::uuid), 'remove/re-add of the same coach produces a new server-chosen grant');
select rowan_test.ok((select count(*) from public.item_shares) = 0, 're-added coach R sees nothing without a fresh share');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/%') = 0, 're-added coach R reads no client A media');
reset role;
