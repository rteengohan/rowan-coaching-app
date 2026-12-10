# rowan-coaching-app
Online fitness coaching PWA built with an AI software team for ISM 6427C.

Clients capture a question or form clip in seconds, the coach answers during the week, and every unresolved item rolls into the next call — with payment, training and follow-up in one place.

**Status (2026-12-10):** research and agent roster complete; no application code yet. Start at [docs/README.md](docs/README.md).

All records in this project are fictional. Food data: [Open Food Facts](https://openfoodfacts.org) (ODbL).

## Setup

Requires Node 22.18 or newer (the local functions server imports `.mts` files with Node's built-in type stripping; on 22.6 to 22.17 add `--experimental-strip-types`).

### Local development and tests
```bash
npm ci
npm run dev                 # Vite dev server (demo works signed out, no keys needed)
npm test                    # unit tests (Vitest); the Netlify build runs this first
npm run build               # typecheck + build into dist/
node tests/support/functions-server.mjs   # serves dist/ + netlify/functions on http://localhost:8888 (PORT overrides)
node tests/support/functions-server.mjs --selftest   # proves a temp .mts function is invoked
npm run test:e2e            # Playwright (uses the functions server; no Netlify site or netlify-cli needed)
npm run test:db             # local MOCK of the Supabase setup SQL, not real Supabase
```
Server and tests use fakes for Anthropic, GitHub, Stripe, Netlify and email. Nothing here calls a paid or live service.

### Environment variable names (values are never in the repo)
| Name | Where it runs | Notes |
|---|---|---|
| `SUPABASE_URL` | browser + functions | Public. Mapped into the browser build by an explicit Vite `define`. |
| `SUPABASE_PUBLISHABLE_KEY` | browser + functions | Public by design (`sb_publishable_...`). Functions forward the signed-in user's own token, so RLS applies. |
| `ANTHROPIC_API_KEY` | functions only, secret | Agents console proposals. |
| `GITHUB_TOKEN` | functions only, secret | Fine-grained, this repo only, Contents: write. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | functions only, secret | Stripe **test** keys only. |
| `PAID_ACTIONS_ENABLED` | functions only | Default off (unset = off). Gates Claude calls and checkout. |

There is no Supabase service-role, secret or admin key anywhere in this project.

### What depends on a provider
| Capability | Label |
|---|---|
| Demo handoff, PWA shell, offline, unit and e2e tests | Sandbox/Test (runs locally, no accounts) |
| Real sign-in (email, Google), RLS against real Supabase | Needs account |
| Netlify project, production deploy from `main`, scheduled reminders | Needs account, Needs owner approval |
| Agents console live commit, Claude proposals | Needs owner approval |
| Stripe checkout, email delivery, installing on a real phone | Needs account / Needs device test |

**Rowan enters every secret** in the provider's settings (Netlify env vars with the Functions scope, marked secret). Agents never ask for secrets in chat and never write them to files.

### Deploying (when approved)
`netlify.toml` runs `npm test && npm run build`, publishes `dist`, and sets the security headers. The class deployment uses production deploys from `main` only, with **Deploy Previews and branch deploys turned off** in the Netlify UI (Branches and deploy contexts > Configure). That is a UI step done at provisioning, with Rowan's go-ahead, in a new project for this repo only.
