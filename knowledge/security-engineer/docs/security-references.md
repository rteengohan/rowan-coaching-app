# Security references

All retrieved **2026-12-10**.

| Control | Source |
|---|---|
| Private buckets: all operations under RLS. Signed URLs expire. | https://supabase.com/docs/guides/storage/buckets/fundamentals |
| Passwordless with PKCE (optional later) | https://supabase.com/docs/guides/auth/auth-email-passwordless · https://supabase.com/docs/guides/auth/sessions/pkce-flow |
| Step 11: publishable vs secret keys (secret keys bypass RLS, so this project has none). Security definer functions never in an exposed schema. A signed URL skips policies because Storage checked them at creation. | https://supabase.com/docs/guides/api/api-keys · https://supabase.com/docs/guides/database/postgres/row-level-security · https://supabase.com/docs/guides/storage/security/access-control (docs source retrieved 2026-12-10, see `knowledge/supabase-auth-engineer/docs/supabase-auth-sources.md`) |
| Netlify: Functions-scoped env vars, marked secret, secret scanning. Only Netlify-hosted code sees unmasked values. | https://docs.netlify.com/build/environment-variables/secrets-controller/ · https://docs.netlify.com/manage/security/secret-scanning/ |
| Stripe: verify `Stripe-Signature`, and never trust the redirect | https://docs.stripe.com/webhooks · https://docs.stripe.com/checkout/fulfillment |
| GitHub contents updates need the current blob `sha`. `PATCH git/refs` with `force:false` is fast-forward only, so a stale proposal fails instead of overwriting. | https://docs.github.com/rest/repos/contents · https://docs.github.com/en/rest/git/refs |
| Agents console class flow: single super admin, one approval, server rechecks, commit to `main`, production deploy, Deploy Previews off | `docs/agents-console-approval.md` (this repo) |
| Claude API key used server-side only. Structured outputs for proposals. | https://platform.claude.com/docs/en/api/messages/create |

**The repo is public.** Anything committed is published. Run `examples/secret-scan.mjs` before every commit.
