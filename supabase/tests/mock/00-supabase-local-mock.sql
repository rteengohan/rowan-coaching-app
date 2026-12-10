-- =============================================================================================
-- LOCAL MOCK ONLY. THIS IS NOT A REAL SUPABASE DATABASE.
-- =============================================================================================
-- A minimal stand-in for the parts of a Supabase Postgres project that our migrations touch, so the
-- migrations and RLS tests can run on a plain local PostgreSQL 16 (throwaway database created by
-- supabase/tests/run-local-mock.sh). It is modelled on Supabase's documented behaviour, written from
-- the docs and memory, not copied from Supabase's source. Differences from the real platform are
-- listed in supabase/tests/RESULTS.md. Never apply this file to a real Supabase project.
--
-- Stubs: roles anon / authenticated / authenticator / service_role / supabase_auth_admin,
--        auth.users, auth.identities, auth.uid(), auth.jwt(), auth.role(),
--        storage.buckets, storage.objects (RLS on), storage.foldername(),
--        Supabase-style default grants on the public schema (broad, so migrations must revoke).
-- =============================================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin noinherit; end if;
end $$;

-- Supabase grants broad privileges on public by default; mirror that so the migrations' revokes matter.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- ------------------------------------------------------------------ auth
create schema auth;
grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;

create table auth.users (
  instance_id        uuid,
  id                 uuid primary key,
  aud                text default 'authenticated',
  role               text default 'authenticated',
  email              text,
  email_confirmed_at timestamptz,
  raw_app_meta_data  jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at         timestamptz default now(),
  updated_at         timestamptz default now(),
  last_sign_in_at    timestamptz,
  banned_until       timestamptz,
  deleted_at         timestamptz,
  is_anonymous       boolean not null default false
);

create table auth.identities (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  provider      text not null,
  provider_id   text not null,
  identity_data jsonb default '{}'::jsonb,
  created_at    timestamptz default now()
);

-- The Auth server inserts users as supabase_auth_admin (no rights on our `private` schema).
grant select, insert, update, delete on auth.users, auth.identities to supabase_auth_admin;

-- Same claim lookup Supabase uses: request.jwt.claims set per request by the API gateway.
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select auth.jwt() ->> 'role'
$$;
grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

-- ------------------------------------------------------------------ storage
create schema storage;
grant usage on schema storage to anon, authenticated, service_role;

create table storage.buckets (
  id         text primary key,
  name       text not null unique,
  owner      uuid,
  public     boolean not null default false,
  created_at timestamptz default now()
);

create table storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets (id),
  name       text not null,
  owner      uuid,
  owner_id   text,
  metadata   jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;

-- Folder parts of an object name, without the file name: 'a/b/c.mp4' -> {a,b}
create function storage.foldername(name text) returns text[] language plpgsql immutable as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;
