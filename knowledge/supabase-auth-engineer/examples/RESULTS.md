# Example results — supabase-auth-engineer (Odile)

Run on **2026-12-10** with Node v22 in the project's cloud container, from the repo root. Output is pasted verbatim. Everything is offline: Supabase is stubbed, and all ids and keys are fictional.

## `node knowledge/supabase-auth-engineer/examples/verify-super-admin.mjs`: PASS (exit 0)

```
ok   no Authorization header          -> 401 (no bearer token)
ok   malformed header                 -> 401 (no bearer token)
ok   token rejected by Auth           -> 401 (token rejected by Supabase Auth)
ok   signed-in client                 -> 403 (not authorized)
ok   user without a profile row       -> 403 (not authorized)
ok   super admin                      -> 200
ok   secret key configured            -> 500 (config: a secret key was supplied; this project never uses one)
ok   legacy service-role-style key    -> 500 (config: legacy key is not the anon/publishable kind; refusing)
ok   legacy anon-style key accepted   -> 200
ok   SUPABASE_URL missing             -> 500 (config: SUPABASE_URL missing)
ok   every Supabase request used the publishable key plus the user's own token

PASS: 11 checks
```

## `node knowledge/supabase-auth-engineer/examples/vite-env-mapping.check.mjs`: PASS (exit 0)

```
ok   two names mapped, other env ignored
ok   secret key fails the build
ok   missing key fails the build
ok   http URL fails the build
PASS: 4 checks
```

## `node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs --self-test`: PASS (exit 0)

Hardened after Vera's review (finding 1) and her re-check.

```
ok   flags   a.js
ok   flags   b.cjs
ok   flags   .env.production
ok   flags   c.html
ok   flags   d.ts
ok   flags   e.ts
ok   flags   f.md
ok   flags   g.jsx
ok   flags   h.yml
ok   flags   i.ts
ok   flags   j.ts
ok   passes  ok1.md
ok   passes  ok2.ts
ok   passes  ok3.ts
SELF-TEST PASS: 11 planted violations flagged, 3 allowed lines passed
```

## `node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs`: PASS (exit 0)

```
PASS: 175 text files scanned (all extensions), no privileged Supabase key names, values, service_role JWTs or admin calls outside the preserved evidence
```

## SQL

The migrations, manual promotion script and RLS tests are tested separately, on a **local mock** (not real Supabase). See `supabase/tests/RESULTS.md`.

## Not tested

| What | Why |
|---|---|
| A real `/auth/v1/user` and `/rest/v1/profiles` round trip | No Supabase project yet (Needs account) |
| `vite-env-mapping.md` inside a real Vite build | No app code yet. The mapping logic is checked by `vite-env-mapping.check.mjs` |
