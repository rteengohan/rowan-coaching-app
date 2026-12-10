# Worked example: environment variable plan (names only; Rowan enters values)

*Updated in Step 11 (2026-12-10, decision D23): Supabase uses only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` plus the user's access token. The earlier `VITE_`-prefixed names and the privileged Supabase key row were removed. **No Supabase service-role, secret or admin key is ever added.***

| Name | Scope | Secret | Notes |
|---|---|---|---|
| `SUPABASE_URL` | Builds, Functions | no | public project URL. The browser build maps this exact name in `vite.config.ts` (`knowledge/supabase-auth-engineer/examples/vite-env-mapping.md`). |
| `SUPABASE_PUBLISHABLE_KEY` | Builds, Functions | **no** (public by design, appears in the bundle) | `sb_publishable_…`, browser-safe because of RLS. Functions forward the user's own token. |
| `STRIPE_SECRET_KEY` (sk_test_…) | Functions | **yes** | test mode until Rowan decides |
| `STRIPE_WEBHOOK_SECRET` | Functions | **yes** | |
| `ANTHROPIC_API_KEY` | Functions | **yes** | Agents console only |
| `GITHUB_TOKEN` | Functions | **yes** | fine-grained, this repo only, **Contents: write** only |
| `RESEND_API_KEY` | Functions | **yes** | test inbox first |
| `OFF_USER_AGENT` | Functions | no | needs a public contact (Q3) |
