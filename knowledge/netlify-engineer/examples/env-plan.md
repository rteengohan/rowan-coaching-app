# Worked example: environment variable plan (names only; Rowan enters values)

| Name | Scope | Secret | Notes |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Builds | no | public |
| `VITE_SUPABASE_ANON_KEY` | Builds | no | browser-safe because of RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Functions | **yes** | server only |
| `STRIPE_SECRET_KEY` (sk_test_…) | Functions | **yes** | test mode until Rowan decides |
| `STRIPE_WEBHOOK_SECRET` | Functions | **yes** | |
| `ANTHROPIC_API_KEY` | Functions | **yes** | Agents console only |
| `GITHUB_TOKEN` | Functions | **yes** | fine-grained, this repo only, **Contents: write** only |
| `RESEND_API_KEY` | Functions | **yes** | test inbox first |
| `OFF_USER_AGENT` | Functions | no | needs a public contact (Q3) |
