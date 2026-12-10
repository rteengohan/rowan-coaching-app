-- LOCAL MOCK ONLY (not real Supabase). Profiles, default role and self-promotion guards.
-- Fictional users only (reserved example.com domain).
\set A  '00000000-0000-4000-8000-00000000000a'
\set B  '00000000-0000-4000-8000-00000000000b'
\set R  '00000000-0000-4000-8000-00000000000c'
\set U  '00000000-0000-4000-8000-00000000000d'
\set C2 '00000000-0000-4000-8000-00000000000e'
\set K  '00000000-0000-4000-8000-00000000000f'

-- The Auth server creates users as supabase_auth_admin, which has no rights on schema private.
set role supabase_auth_admin;
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  (:'A',  'juniper.vale@example.com',  now(), '{"provider":"email"}',  '{"display_name":"Demo client Juniper Vale"}'),
  (:'B',  'ash.moreno@example.com',    now(), '{"provider":"email"}',  '{"display_name":"Demo client Ash Moreno"}'),
  (:'R',  'demo-coach@example.com',    now(), '{"provider":"google"}', '{"full_name":"Demo coach Rowan"}'),
  (:'U',  'unverified@example.com',    null,  '{"provider":"email"}',  '{}'),
  (:'C2', 'second-admin@example.com',  now(), '{"provider":"email"}',  '{}'),
  (:'K',  'other-coach@example.com',   now(), '{"provider":"email"}',  '{"display_name":"Demo coach Kit Lane","role":"coach"}');
insert into auth.identities (user_id, provider, provider_id) values
  (:'A','email',:'A'), (:'B','email',:'B'), (:'R','google','google-demo-0001'),
  (:'U','email',:'U'), (:'C2','email',:'C2'), (:'K','email',:'K');
reset role;

select rowan_test.ok((select count(*) from public.profiles) = 6, 'trigger created one profile per new auth user (inserted as supabase_auth_admin)');
select rowan_test.ok((select bool_and(role = 'client' and not is_super_admin) from public.profiles), 'every new profile is an ordinary client, never super admin');
select rowan_test.ok((select role from public.profiles where id = :'K') = 'client', 'user metadata "role":"coach" is ignored at sign-up');
select rowan_test.ok((select display_name from public.profiles where id = :'R') = 'Demo coach Rowan', 'display name copied from OAuth full_name');

-- ---- as client A
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';
select rowan_test.ok((select count(*) from public.profiles) = 1, 'client A sees only their own profile');
select rowan_test.throws($$update public.profiles set role = 'coach' where id = auth.uid()$$, 'client A cannot set own role to coach');
select rowan_test.throws($$update public.profiles set is_super_admin = true where id = auth.uid()$$, 'client A cannot make themself super admin');
select rowan_test.throws($$insert into public.profiles (id, role) values ('00000000-0000-4000-8000-0000000000aa', 'coach')$$, 'client A cannot insert a profile');
select rowan_test.throws($$select set_config('app.allow_role_change','owner-manual',true); update public.profiles set is_super_admin = true where id = auth.uid()$$, 'client A cannot promote even after setting the owner flag');
select rowan_test.ok(rowan_test.affected($$update public.profiles set display_name = 'Juniper V.' where id = auth.uid()$$) = 1, 'client A can edit own display name');
select rowan_test.ok(rowan_test.affected($$update public.profiles set display_name = 'hacked' where id = '00000000-0000-4000-8000-00000000000b'$$) = 0, 'client A cannot edit client B profile');
select rowan_test.throws($$delete from public.profiles where id = auth.uid()$$, 'client A cannot delete a profile row');
select rowan_test.throws($$select private.role_of('00000000-0000-4000-8000-00000000000b')$$, 'private.role_of is not executable by users');
select rowan_test.throws($$select count(*) from auth.users$$, 'users cannot read auth.users');
reset role;

-- ---- anonymous visitor
set role anon;
set request.jwt.claims = '{"role":"anon"}';
select rowan_test.throws($$select count(*) from public.profiles$$, 'anon has no access to profiles');
reset role;

-- ---- the guard also refuses an accidental owner UPDATE without the transaction flag
select rowan_test.throws($$update public.profiles set is_super_admin = true where id = '00000000-0000-4000-8000-00000000000b'$$, 'owner SQL without the owner-manual flag is refused');
select rowan_test.throws($$update public.profiles set id = '00000000-0000-4000-8000-0000000000bb' where id = '00000000-0000-4000-8000-00000000000b'$$, 'profile id is immutable');
