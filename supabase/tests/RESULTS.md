# Supabase setup SQL — test results (LOCAL MOCK, NOT real Supabase)

**Run on 2026-12-10.** This file is the evidence behind the "89 checks" figure in `docs/login-plan.md` (Ines's peer review, item B2).

> **What this is:** a throwaway database on a **local PostgreSQL 16.15** in the project's cloud container, plus the stand-in `supabase/tests/mock/00-supabase-local-mock.sql`. The stand-in stubs Supabase's roles, `auth.users`, `auth.identities`, `auth.uid()`, `auth.jwt()`, `storage.buckets`, `storage.objects` (RLS on) and `storage.foldername()`, and it grants Supabase's broad defaults on `public`. **It is not a real Supabase database**, and it was written from the docs and memory, not copied from Supabase's source.

## QA run (Quinn, `qa-engineer`, separate session): `bash supabase/tests/run-local-mock.sh`

Verbatim stdout as Quinn reported it. Quinn's harness didn't capture exit codes, so see the next section.

```
== LOCAL MOCK (plain PostgreSQL + Supabase stand-in), NOT real Supabase ==
   PostgreSQL 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1) on x86_64-pc-linux-gnu, compiled by gcc (Ubuntu 13.3.0-6ubuntu2~24.04.1) 13.3.0, 64-bit
NOTICE:  database "rowan_auth_local_mock" does not exist, skipping
-- load mock + migrations
  ok - applied 00-supabase-local-mock.sql
  ok - applied 20261210000100_profiles_and_roles.sql
  ok - applied 20261210000200_items_and_sharing.sql
  ok - applied 20261210000300_private_media_storage.sql
  ok - applied 00-test-helpers.sql
-- 01 profiles and roles
  ok - trigger created one profile per new auth user (inserted as supabase_auth_admin)
  ok - every new profile is an ordinary client, never super admin
  ok - user metadata "role":"coach" is ignored at sign-up
  ok - display name copied from OAuth full_name
  ok - client A sees only their own profile
  ok - client A cannot set own role to coach [42501: permission denied for table profiles]
  ok - client A cannot make themself super admin [42501: permission denied for table profiles]
  ok - client A cannot insert a profile [42501: permission denied for table profiles]
  ok - client A cannot promote even after setting the owner flag [42501: permission denied for table profiles]
  ok - client A can edit own display name
  ok - client A cannot edit client B profile
  ok - client A cannot delete a profile row [42501: permission denied for table profiles]
  ok - private.role_of is not executable by users [42501: permission denied for function role_of]
  ok - users cannot read auth.users [42501: permission denied for table users]
  ok - anon has no access to profiles [42501: permission denied for table profiles]
  ok - owner SQL without the owner-manual flag is refused [42501: role changes are owner-only (supabase/manual/promote-super-admin.sql)]
  ok - profile id is immutable [42501: profile id is immutable]
-- 02 manual promotion script (supabase/manual/promote-super-admin.sql)
  ok - PART 1 is read-only and returns exactly the one candidate row
  ok - PART 2 refuses while placeholders are unchanged
  ok - PART 2 refuses an unverified identity
  ok - PART 2 refuses when id and email do not match one user
  ok - PART 2 promotes the verified candidate
  ok - PART 2 refuses a second super admin
  ok - PART 2 refuses to re-run on the same user
  ok - unique index blocks a second super admin even via direct owner SQL
  ok - promotion set only is_super_admin (role stays client)
  ok - PART 3 refuses an unverified identity
-- 03 sharing: super admin alone, group member, unrelated coach
  ok - media bucket exists and is private
  ok - super admin without coach role cannot be assigned as a coach [42501: new row violates row-level security policy for table "coach_assignments"]
  ok - super admin assigns client B to coach K (as themself, under RLS)
  ok - a client cannot be assigned as a coach [42501: new row violates row-level security policy for table "coach_assignments"]
  ok - client cannot assign themself a coach [42501: new row violates row-level security policy for table "coach_assignments"]
  ok - draft has no shared_at
  ok - shared item gets a database-set shared_at
  ok - client A uploads draft media into own folder
  ok - client A uploads shared-item media into own folder
  ok - client A cannot upload into client B folder [42501: new row violates row-level security policy for table "objects"]
  ok - upload path must be {uid}/{item uuid}/{file} [42501: new row violates row-level security policy for table "objects"]
  ok - upload path without an item folder is refused [42501: new row violates row-level security policy for table "objects"]
  ok - client A cannot create an item owned by client B [42501: permission denied for table items]
  ok - item media_path must be inside the owner folder [23514: new row for relation "items" violates check constraint "items_media_path_owned"]
  ok - client cannot set shared_at directly [42501: permission denied for table items]
  ok - retry create #1 (ignore-duplicates) succeeds
  ok - retry create #2 of the same UUID succeeds without error
  ok - a retried create leaves exactly one row
  ok - merge-style upsert that rewrites id is refused (not supported; edits are PATCHes) [42501: permission denied for table items]
  ok - item media_path cannot contain an extra folder [23514: new row for relation "items" violates check constraint "items_media_path_owned"]
  ok - item media_path cannot be a dot-dot segment [23514: new row for relation "items" violates check constraint "items_media_path_owned"]
  ok - group member B cannot read any of client A items (draft or shared)
  ok - group member B cannot read any of client A media
  ok - group member B cannot edit client A items
  ok - group member B cannot delete client A media
  ok - super admin status alone reads no items (not even shared ones)
  ok - super admin status alone reads no media
  ok - unrelated coach K cannot read client A items
  ok - unrelated coach K cannot read client A media
  ok - coach K reads the shared item of assigned client B (positive control)
  ok - coach K reads the shared media of assigned client B (positive control)
  ok - coach access is read-only for now (no item updates)
  ok - a coach cannot assign themself to another client [42501: new row violates row-level security policy for table "coach_assignments"]
  ok - anon has no access to items [42501: permission denied for table items]
  ok - anon sees no storage objects
-- PART 3: coach role for the verified super admin
  ok - PART 3 grants the coach role to the verified candidate
-- 04 sharing: assigned coach
  ok - super admin with coach role assigns client A to themself
  ok - assigned coach reads client A shared item
  ok - assigned coach cannot read client A unshared draft
  ok - assigned coach reads media of the shared item
  ok - assigned coach cannot read media of the unshared draft
  ok - coach R cannot read client B shared item (B is assigned to K)
  ok - coach R cannot read client B media
  ok - assigned coach can read client A profile
  ok - client A deliberately shares the draft
  ok - after sharing, assigned coach reads the item
  ok - after sharing, assigned coach reads its media
  ok - after sharing, group member B still cannot read it
  ok - after sharing, group member B still cannot read its media
  ok - after sharing, unrelated coach K still cannot read it
  ok - client A un-shares it
  ok - un-sharing clears shared_at
  ok - after un-sharing, coach loses access to the item
  ok - after un-sharing, coach loses access to its media
  ok - super admin removes the A assignment
  ok - without an assignment, the coach reads no client A items
  ok - without an assignment, the coach reads no client A media
== LOCAL MOCK RESULT: 89 passed, 0 failed (NOT a real Supabase database) ==
```

## Exit codes (Maren, same commands, run immediately after)

```
exit=0 | bash supabase/tests/run-local-mock.sh | == LOCAL MOCK RESULT: 89 passed, 0 failed (NOT a real Supabase database) ==
exit=0 | node knowledge/supabase-auth-engineer/examples/verify-super-admin.mjs | PASS: 11 checks
exit=0 | node knowledge/supabase-auth-engineer/examples/vite-env-mapping.check.mjs | PASS: 4 checks
exit=0 | node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs --self-test | SELF-TEST PASS: 11 planted violations flagged, 3 allowed lines passed
exit=0 | node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs | PASS: 174 text files scanned (all extensions), no privileged Supabase key names, values, service_role JWTs or admin calls outside the preserved evidence
exit=0 | node knowledge/agent-console-engineer/examples/approval-guard.mjs | SUMMARY: PASS (40/40 cases matched expected verdicts)
exit=0 | node knowledge/agent-console-engineer/examples/proposal-schema.mjs | SUMMARY: PASS (7/7 cases matched expected verdicts)
exit=0 | node knowledge/security-engineer/examples/secret-scan.mjs | clean: 177 files scanned, no secrets or personal emails found
exit=0 | node knowledge/agent-builder/examples/validate-agents.mjs | OK: 16 agents, all skills, knowledge folders and agent-brains rows check out.
exit=0 | claude plugin validate .claude/agents | √ Validation passed
exit=0 | claude plugin validate .claude/skills | √ Validation passed
```

## Kinds of verification

| Kind | What | Result |
|---|---|---|
| **Local mock DB** | Mock and migrations apply (5). Profiles and self-promotion (17). Manual promotion script refusal and success cases (10, plus 1 PART 3 grant). Sharing, storage ownership, retries, group member, unrelated coach, super-admin-alone (35). Assigned coach, share and un-share, unassign (21). | 89 passed, 0 failed |
| **Mutation check (local mock)** | Removing `visibility = 'shared'` from the coach item policy, and making super admin imply coach, in a scratch copy | 6 tests failed, as intended, so the tests catch these regressions |
| **Static/offline** | `verify-super-admin.mjs`, `vite-env-mapping.check.mjs`, `no-privileged-keys-scan.mjs` (+ `--self-test`), `approval-guard.mjs`, `proposal-schema.mjs`, `secret-scan.mjs`, validators | All PASS (see above) |
| **Not tested** | Real Supabase project. Storage API (TUS, upsert headers, signed URLs). PostgREST request path and `Prefer: resolution=ignore-duplicates`. pg_graphql exposure of the `private` schema. The new-user trigger under the real Auth server. Google OAuth. Confirmation and recovery emails. Installed-app sign-in on iPhone and Android. | Needs account / Needs device test |

## Known differences from real Supabase (re-run 01, 03 and 04 on the real project before anything is labelled Live)

1. The migrations run as a **superuser** here. On Supabase they run as `postgres`, which isn't a full superuser, so grants and policy creation on `storage.objects` must be confirmed there.
2. Users are impersonated with `set role authenticated` plus `request.jwt.claims`, the same mechanism the Data API uses. Real requests also pass through PostgREST, which builds its own SQL (for example for upserts).
3. Storage objects are inserted directly into `storage.objects`. The real Storage API, TUS, `x-upsert` and signed-URL creation aren't exercised.
4. pg_graphql isn't present. Check on the real project that the `private` schema isn't exposed (Vera's finding 6).

## Step 12 (2026-12-10): runner false-pass fix (Odile; reviewer Vera)

Bug: `tally < <(run_psql ...)` counted only `ok - ` / `not ok - ` lines and discarded psql's exit status, so a section that errored, was missing or printed nothing added nothing to FAIL and the run could pass with zero tests.

Fix in `run-local-mock.sh` (local mock, not real Supabase): each section's output goes to a temp file so psql's status is kept. The run now fails, with a printed reason, when a section's psql exits non-zero, when a section has fewer `ok - ` lines than its declared minimum (01: 17, 03: 35, 04: 21), when a test file is missing, when any `not ok - ` appears, or when total PASS is 0. `TEST_DIR` overrides where the numbered test files are read from. If tests are legitimately added or removed, update the minimums in the script deliberately.

`selftest-runner.sh` builds the bad cases in a temp dir (not committed) and requires each to exit non-zero with the expected reason.

```
exit=0 | bash supabase/tests/run-local-mock.sh | == LOCAL MOCK RESULT: 89 passed, 0 failed (NOT a real Supabase database) ==
exit=0 | bash supabase/tests/selftest-runner.sh | == RUNNER SELF-TEST (local mock): 4 of 4 bad cases correctly rejected ==
```

| Self-test case | Runner exit | Reason printed |
|---|---|---|
| (a) empty 04 test file | 1 | only 0 'ok - ' line(s), declared minimum is 21 |
| (b) failing assertion appended to 04 | 1 | 1 failing assertion(s) |
| (c) `select 1/0;` appended to 04 | 1 | psql exited with status 3 |
| (d) zero test files | 1 | test file missing (01, 03 and 04) |
