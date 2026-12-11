-- LOCAL MOCK ONLY (not real Supabase). Runs after PART 2 promoted R to super admin, BEFORE R has the
-- coach role. Proves super-admin status alone grants no client data, and sets up fictional data.
\set A  '00000000-0000-4000-8000-00000000000a'
\set B  '00000000-0000-4000-8000-00000000000b'
\set R  '00000000-0000-4000-8000-00000000000c'
\set K  '00000000-0000-4000-8000-00000000000f'
\set D1 '10000000-0000-4000-8000-0000000000d1'
\set S1 '10000000-0000-4000-8000-0000000000a1'
\set S2 '10000000-0000-4000-8000-0000000000b2'

-- Owner-only setup (like PART 3, done directly here): K is an unrelated coach.
begin;
set local app.allow_role_change = 'owner-manual';
update public.profiles set role = 'coach' where id = :'K';
commit;

select rowan_test.ok((select public from storage.buckets where id = 'media') = false, 'media bucket exists and is private');

-- ---- R: super admin, not a coach
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.throws($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000c')$$, 'super admin without coach role cannot be assigned as a coach');
select rowan_test.lives($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000f')$$, 'super admin assigns client B to coach K (as themself, under RLS)');
select rowan_test.throws($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b')$$, 'a client cannot be assigned as a coach');
reset role;

-- ---- client A captures: one unshared draft, one shared item, and media for both
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.throws($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000f')$$, 'client cannot assign themself a coach');
insert into public.items (id, kind, body, media_path) values
  (:'D1', 'form_video', 'Demo draft: squat depth check (not shared)', :'A' || '/' || :'D1' || '/clip.mp4');
insert into public.items (id, kind, body, visibility, media_path) values
  (:'S1', 'form_video', 'Demo shared: deadlift lockout question', 'shared', :'A' || '/' || :'S1' || '/clip.mp4');
select rowan_test.ok((select shared_at is null from public.items where id = :'D1'), 'draft has no shared_at');
select rowan_test.ok((select shared_at is not null from public.items where id = :'S1'), 'shared item gets a database-set shared_at');
select rowan_test.lives($$insert into storage.objects (bucket_id, name, owner_id) values ('media', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000d1/clip.mp4', auth.uid()::text)$$, 'client A uploads draft media into own folder');
select rowan_test.lives($$insert into storage.objects (bucket_id, name, owner_id) values ('media', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000a1/clip.mp4', auth.uid()::text)$$, 'client A uploads shared-item media into own folder');
select rowan_test.throws($$insert into storage.objects (bucket_id, name) values ('media', '00000000-0000-4000-8000-00000000000b/10000000-0000-4000-8000-0000000000b2/evil.mp4')$$, 'client A cannot upload into client B folder');
select rowan_test.throws($$insert into storage.objects (bucket_id, name) values ('media', '00000000-0000-4000-8000-00000000000a/not-a-uuid/x.mp4')$$, 'upload path must be {uid}/{item uuid}/{file}');
select rowan_test.throws($$insert into storage.objects (bucket_id, name) values ('media', '00000000-0000-4000-8000-00000000000a/clip.mp4')$$, 'upload path without an item folder is refused');
select rowan_test.throws($$insert into public.items (id, owner_id, kind) values ('10000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-00000000000b', 'note')$$, 'client A cannot create an item owned by client B');
select rowan_test.throws($$insert into public.items (id, kind, media_path) values ('10000000-0000-4000-8000-0000000000e2', 'note', '00000000-0000-4000-8000-00000000000b/10000000-0000-4000-8000-0000000000e2/x.mp4')$$, 'item media_path must be inside the owner folder');
select rowan_test.throws($$insert into public.items (id, kind, shared_at) values ('10000000-0000-4000-8000-0000000000e3', 'note', now())$$, 'client cannot set shared_at directly');
-- Outbox retries (D7): the same create sent twice -> one row, no error (ignore-duplicates = ON CONFLICT DO NOTHING)
select rowan_test.lives($$insert into public.items (id, kind, body) values ('10000000-0000-4000-8000-0000000000f1', 'note', 'Demo retry') on conflict (id) do nothing$$, 'retry create #1 (ignore-duplicates) succeeds');
select rowan_test.lives($$insert into public.items (id, kind, body) values ('10000000-0000-4000-8000-0000000000f1', 'note', 'Demo retry') on conflict (id) do nothing$$, 'retry create #2 of the same UUID succeeds without error');
select rowan_test.ok((select count(*) from public.items where id = '10000000-0000-4000-8000-0000000000f1') = 1, 'a retried create leaves exactly one row');
select rowan_test.throws_code($$insert into public.items (id, kind, body) values ('10000000-0000-4000-8000-0000000000f1', 'note', 'stale replay') on conflict (id) do update set id = excluded.id, body = excluded.body$$, '42501', 'merge-style upsert that rewrites id is refused (not supported; edits are PATCHes)');
select rowan_test.throws($$insert into public.items (id, kind, media_path) values ('10000000-0000-4000-8000-0000000000e4', 'note', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000e4/sub/x.mp4')$$, 'item media_path cannot contain an extra folder');
select rowan_test.throws($$insert into public.items (id, kind, media_path) values ('10000000-0000-4000-8000-0000000000e5', 'note', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000e5/..')$$, 'item media_path cannot be a dot-dot segment');
reset role;

-- ---- client B (same fictional group as A) shares an item
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';
insert into public.items (id, kind, body, visibility, media_path) values
  (:'S2', 'voice_memo', 'Demo shared: knee feels fine today', 'shared', :'B' || '/' || :'S2' || '/memo.m4a');
insert into storage.objects (bucket_id, name, owner_id) values ('media', :'B' || '/' || :'S2' || '/memo.m4a', :'B');
-- Explicit, assignment-bound share to coach K (migration 20261211000100); the legacy flag alone grants nothing.
select grant_id as gb from public.my_coach() \gset
select rowan_test.lives(format('select public.share_question(%L, %L, %L, %L)', :'S2', :'gb', :'B' || '/' || :'S2' || '/memo.m4a', gen_random_uuid()), 'client B explicitly shares S2 with coach K');
select rowan_test.ok((select count(*) from public.items where owner_id = :'A') = 0, 'group member B cannot read any of client A items (draft or shared)');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/%') = 0, 'group member B cannot read any of client A media');
select rowan_test.ok(rowan_test.affected($$update public.items set body = 'x' where owner_id = '00000000-0000-4000-8000-00000000000a'$$) = 0, 'group member B cannot edit client A items');
select rowan_test.ok(rowan_test.affected($$delete from storage.objects where name like '00000000-0000-4000-8000-00000000000a/%'$$) = 0, 'group member B cannot delete client A media');
reset role;

-- ---- R again: super admin only, still no coach role and no assignment
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items) = 0, 'super admin status alone reads no items (not even shared ones)');
select rowan_test.ok((select count(*) from storage.objects where bucket_id = 'media') = 0, 'super admin status alone reads no media');
reset role;

-- ---- K: a coach, but assigned to B only
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000f","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items where owner_id = :'A') = 0, 'unrelated coach K cannot read client A items');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/%') = 0, 'unrelated coach K cannot read client A media');
select rowan_test.ok((select count(*) from public.item_shares where item_id = :'S2') = 1, 'coach K reads the explicit share from assigned client B (positive control)');
select rowan_test.ok((select count(*) from public.items where id = :'S2') = 0, 'coach K has no direct item access (old path retired)');
select rowan_test.ok((select count(*) from storage.objects where name like :'B' || '/' || :'S2' || '/%') = 1, 'coach K reads the shared media of assigned client B (positive control)');
select rowan_test.ok(rowan_test.affected($$update public.items set body = 'coach edit' where id = '10000000-0000-4000-8000-0000000000b2'$$) = 0, 'coach access is read-only for now (no item updates)');
select rowan_test.throws($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000f')$$, 'a coach cannot assign themself to another client');
reset role;

-- ---- anon
set role anon;
set request.jwt.claims = '{"role":"anon"}';
select rowan_test.throws($$select count(*) from public.items$$, 'anon has no access to items');
select rowan_test.ok((select count(*) from storage.objects) = 0, 'anon sees no storage objects');
reset role;
