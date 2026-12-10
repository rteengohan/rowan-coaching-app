# Worked example: threat model excerpt (not executable)

*Updated in Step 11 (2026-12-10).*

| Asset | Threat | Control | Test |
|---|---|---|---|
| Client form videos | Another client guesses a path. The coach reads an unshared draft. | Private bucket. Owner folder `{uid}/{item}/`. Coach read only for **shared** items of **assigned** clients. Signed URLs only under the user's own token, short expiry, never logged. | `supabase/tests/03-*.test.sql`, `04-*.test.sql` (local mock) |
| Coach and super-admin roles | Demo switch, user metadata or self-update grants coach or super admin. Super admin used as a data back door. | Roles in `public.profiles`: column grant plus guard trigger, and changes only by owner manual SQL (`supabase/manual/promote-super-admin.sql`). Single super admin by unique index. The super-admin flag grants no client data. Demo is client-side only. | `supabase/tests/01-*.test.sql`, promotion cases in `run-local-mock.sh` |
| Supabase keys | A privileged key leaks from Netlify or the bundle | **No service-role, secret or admin key exists.** Only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` + the user's token. Functions refuse a secret-looking key. | `knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs` |
| Payments | Fake "paid" via the redirect URL | Paid only from a signature-verified webhook | `webhook-signature.mjs`, `webhook-dedupe.mjs` |
| Agents console | Prompt injection makes the agent edit auth or secrets. A non-admin or replayed approval. A stale overwrite of `main`. | One explicit super-admin approval, then server rechecks (authorization via the user's own token plus `profiles.is_super_admin`, diff hash, **exact-path allowlist of schema-validated public content files** (class scope `content/checkin-questions.json`, update only), expected file version, rate limit, idempotency). Fast-forward-only commit (`force:false`). Tests in the production build. No secrets in context. | `agent-console-engineer/examples/approval-guard.mjs` |
| Public repo | The private brief or keys get committed | `.gitignore`, secret scan, review | `secret-scan.mjs` |
