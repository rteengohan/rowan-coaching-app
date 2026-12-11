-- LOCAL MOCK ONLY (not real Supabase). Since migration 20261211000100 the coach reads only explicit,
-- assignment-bound shares (section 07); the legacy visibility flag grants nothing. Runs after PART 3 gave R the coach role. R is assigned to A.
\set A  '00000000-0000-4000-8000-00000000000a'
\set R  '00000000-0000-4000-8000-00000000000c'
\set D1 '10000000-0000-4000-8000-0000000000d1'
\set S1 '10000000-0000-4000-8000-0000000000a1'
\set S2 '10000000-0000-4000-8000-0000000000b2'

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.lives($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000c')$$, 'super admin with coach role assigns client A to themself');
select rowan_test.ok((select count(*) from public.items where id = :'S1') = 0, 'legacy shared flag alone no longer grants the coach the item (explicit share required, section 07)');
select rowan_test.ok((select count(*) from public.items where id = :'D1') = 0, 'assigned coach cannot read client A unshared draft');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'S1' || '/%') = 0, 'legacy shared flag alone no longer grants its media (explicit share required)');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'D1' || '/%') = 0, 'assigned coach cannot read media of the unshared draft');
select rowan_test.ok((select count(*) from public.items where id = :'S2') = 0, 'coach R cannot read client B shared item (B is assigned to K)');
select rowan_test.ok((select count(*) from storage.objects where name like '00000000-0000-4000-8000-00000000000b/%') = 0, 'coach R cannot read client B media');
select rowan_test.ok((select count(*) from public.profiles where id = :'A') = 1, 'assigned coach can read client A profile');
reset role;

-- client A shares the draft, then un-shares it
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.ok(rowan_test.affected($$update public.items set visibility = 'shared' where id = '10000000-0000-4000-8000-0000000000d1'$$) = 1, 'client A deliberately shares the draft');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items where id = :'D1') = 0, 'setting the legacy shared flag does not share it with the coach');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'D1' || '/%') = 0, 'setting the legacy shared flag does not share its media');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items where id = :'D1') = 0, 'after sharing, group member B still cannot read it');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'D1' || '/%') = 0, 'after sharing, group member B still cannot read its media');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000f","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items where id = :'D1') = 0, 'after sharing, unrelated coach K still cannot read it');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.ok(rowan_test.affected($$update public.items set visibility = 'draft' where id = '10000000-0000-4000-8000-0000000000d1'$$) = 1, 'client A un-shares it');
select rowan_test.ok((select shared_at is null from public.items where id = :'D1'), 'un-sharing clears shared_at');
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.items where id = :'D1') = 0, 'after un-sharing, coach loses access to the item');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'D1' || '/%') = 0, 'after un-sharing, coach loses access to its media');
reset role;

-- Assignment removed -> access gone, even for the super admin who is also a coach
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok(rowan_test.affected($$delete from public.coach_assignments where client_id = '00000000-0000-4000-8000-00000000000a'$$) = 1, 'super admin removes the A assignment');
select rowan_test.ok((select count(*) from public.items where owner_id = :'A') = 0, 'without an assignment, the coach reads no client A items');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/%') = 0, 'without an assignment, the coach reads no client A media');
reset role;
