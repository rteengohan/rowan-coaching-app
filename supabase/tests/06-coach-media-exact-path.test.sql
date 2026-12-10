-- LOCAL MOCK ONLY (not real Supabase). A shared clip grants the assigned coach access to that
-- exact object only, never to an unshared sibling in the same item folder.
\set A  '00000000-0000-4000-8000-00000000000a'
\set S1 '10000000-0000-4000-8000-0000000000a1'

-- R (coach) is re-assigned to A for this section (section 04 removed the assignment).
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.lives($$insert into public.coach_assignments (client_id, coach_id) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000c')$$, 'R is assigned to client A again');
reset role;

-- Client A puts an unshared retake next to the shared clip, in the same item folder.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.lives($$insert into storage.objects (bucket_id, name, owner_id) values ('media', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000a1/retake.mp4', auth.uid()::text)$$, 'client A stores an unshared sibling in the shared item folder');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'S1' || '/%') = 2, 'client A sees both of their own objects');
reset role;

-- The assigned coach reads the shared clip (items.media_path) and nothing else in that folder.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from storage.objects where name = :'A' || '/' || :'S1' || '/clip.mp4') = 1, 'assigned coach reads the exact shared clip');
select rowan_test.ok((select count(*) from storage.objects where name = :'A' || '/' || :'S1' || '/retake.mp4') = 0, 'assigned coach cannot read the unshared sibling');
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'S1' || '/%') = 1, 'only one object in the shared folder is visible to the coach');
select rowan_test.ok(private.coach_can_read_media(:'A' || '/' || :'S1' || '/retake.mp4') = false, 'helper denies the sibling path directly');
select rowan_test.ok(private.coach_can_read_media(:'A' || '/' || :'S1' || '/clip.mp4') = true, 'helper allows the recorded media_path');
reset role;

-- Extra negatives (Vera's review): a shared item with no media_path exposes nothing in its folder,
-- media_path can't point into another item's folder, and re-pointing media_path moves access.
\set N1 '10000000-0000-4000-8000-0000000000c1'
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.lives($$insert into public.items (id, kind, body, visibility) values ('10000000-0000-4000-8000-0000000000c1', 'note', 'Shared note, no clip', 'shared')$$, 'client A shares an item with no media_path');
select rowan_test.lives($$insert into storage.objects (bucket_id, name, owner_id) values ('media', '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000c1/stray.mp4', auth.uid()::text)$$, 'client A stores a file in that item folder anyway');
select rowan_test.throws($$update public.items set media_path = '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000d1/clip.mp4' where id = '10000000-0000-4000-8000-0000000000c1'$$, 'media_path cannot point into another item folder');
select rowan_test.lives($$update public.items set media_path = '00000000-0000-4000-8000-00000000000a/10000000-0000-4000-8000-0000000000a1/retake.mp4' where id = '10000000-0000-4000-8000-0000000000a1'$$, 'client A re-points the shared item to the retake');
reset role;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000c","role":"authenticated"}';
select rowan_test.ok((select count(*) from storage.objects where name like :'A' || '/' || :'N1' || '/%') = 0, 'a shared item without media_path exposes no file in its folder');
select rowan_test.ok((select count(*) from storage.objects where name = :'A' || '/' || :'S1' || '/retake.mp4') = 1, 'after re-pointing, the coach reads the new media_path');
select rowan_test.ok((select count(*) from storage.objects where name = :'A' || '/' || :'S1' || '/clip.mp4') = 0, 'after re-pointing, the old clip is no longer readable');
reset role;
