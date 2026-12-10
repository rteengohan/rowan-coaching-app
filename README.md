# rowan-coaching-app
**Just Keep Rowan Fitness**: an online fitness coaching PWA built with an AI software team for ISM 6427C (Dr. Lee's 16-step guide).

Clients capture a question or form clip in seconds, the coach answers during the week, and every unresolved item rolls into the next call, with payment, training and follow-up in one place.

All records in this project are fictional. Food data: [Open Food Facts](https://openfoodfacts.org) (ODbL / DbCL).

## Try it
- **Live site:** <https://rowan-coaching-app.netlify.app/>
- **Signed-out handoff demo (fictional sample week):** <https://rowan-coaching-app.netlify.app/demo/today>. No account, card, camera or AI credits needed. Each browser keeps its own resettable copy.
- **90-second demo script:** [docs/demo-guide.md](docs/demo-guide.md), plus the in-app walkthrough at <https://rowan-coaching-app.netlify.app/guide/>.
- The [project team](docs/agent-brains.md) has 21 agents in this source copy, including [Dream](knowledge/dream-agent/README.md) for coaching experiments and [Arden](knowledge/business-risk-reviewer/README.md) for read-only business risk review. The [public team page](https://rowan-coaching-app.netlify.app/team) reflects the last deployment. The [Step 12 handoffs](docs/step-12-contributions.md) cover actual contributions.
- **Owner-only Claude drafting:** [docs/ai-drafting.md](docs/ai-drafting.md).
- **Project docs:** start at [docs/README.md](docs/README.md). Test evidence: [tests/RESULTS.md](tests/RESULTS.md).

## What is implemented, and what is not

### Implemented and tested (fictional data, works signed out)
| Capability | Label |
|---|---|
| Weekly handoff: client taps Ask Rowan mid-workout, attaches the bundled sample form clip, shares; coach replies, flags for the call and adds a follow-up; the client sees it on Today | Live on the site (data stays on the device) |
| Weekly check-in (three questions from `content/checkin-questions.json`), progress, optional weigh-ins, messages, schedule, reminders preview, notifications, attendance, payments ledger views | Sandbox/Test (on-device demo) |
| Food lookup through a Netlify Function (keyless Open Food Facts), manual meals, estimates kept separate, unknown values stay unknown | Sandbox/Test |
| Installable PWA: manifest, icons, offline shell, safe service worker | Sandbox/Test; Needs device test on a real phone |
| Sign-in pages (email/password, confirmation, recovery, Google) with fail-closed protected routes | Needs account for each provider flow (Google sign-in and email delivery have not been tested end to end here) |

Real client coaching records, messages, media and payments are **not** stored for real accounts in this class build: the coaching features run only in the fictional demo.

### Provider prerequisites (set up by Rowan, never by an agent)
- **Supabase:** the four migrations in `supabase/migrations/`, the auth redirect URLs `/auth/callback` and `/auth/reset`, and owner-only super-admin promotion (`supabase/manual/promote-super-admin.sql`).
- **Netlify:** this repo's own project, production deploys from `main` only, with Deploy Previews and branch deploys turned off. The AI Gateway supplies the drafting credentials (see below).
- **GitHub:** a fine-grained token for this repository only (Contents read/write), stored as a Netlify production secret.
- **Stripe** (optional, test mode only) and email delivery: not configured. Card checkout stays off and refuses live keys.

### Owner-only actions (super admin, in `/agents`)
- **Draft a change with Claude:** at most **two draft attempts per day** in total, reserved before the call (failed attempts count, nothing is retried), through the Netlify AI Gateway only. There is no personal Anthropic key and no browser key. Details: [docs/ai-drafting.md](docs/ai-drafting.md).
- **Approve:** the owner reviews the diff, then rejects or approves once. The server rechecks identity, the single allowed file (`content/checkin-questions.json`), the schema, the file version, the exact diff, replay keys and rate limits, then commits that one file to `main`. Netlify runs the production deploy (tests run in the build).
- **Verify:** the console reads the public `https://rowan-coaching-app.netlify.app/version.json` (cache bypassed, fixed origin, no Netlify token). It shows **Live** only when production serves the exact approved commit; an older stamp is pending, an unreadable one unverified.

No owner change has been made through the console yet. The owner's own request and approval come in Step 15.

## Setup

Requires Node 22.18 or newer (the local functions server imports `.mts` files with Node's built-in type stripping; on 22.6 to 22.17 add `--experimental-strip-types`).

### Local development and tests
```bash
npm ci
npm run dev                 # Vite dev server (demo works signed out, no keys needed)
npm test                    # unit tests (Vitest); the Netlify build runs this first
npm run build               # typecheck + build into dist/ (writes dist/version.json)
node tests/support/functions-server.mjs   # serves dist/ + netlify/functions on http://localhost:8888 (PORT overrides)
npm run test:e2e            # Playwright (E2E_PORT overrides the port; no Netlify site or netlify-cli needed)
npm run test:db             # local MOCK of the Supabase setup SQL, not real Supabase
```
Tests use fakes for the AI Gateway, GitHub, Stripe, Netlify and email. Nothing here calls a paid or live service.

### Environment variable names (values are never in the repo)
| Name | Where it runs | Who sets it | Notes |
|---|---|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | browser + functions | Rowan | Public by design. Functions forward the signed-in user's own token, so RLS applies. |
| `NETLIFY_AI_GATEWAY_URL` (or `NETLIFY_AI_GATEWAY_BASE_URL`), `NETLIFY_AI_GATEWAY_KEY`, `ANTHROPIC_BASE_URL` | functions only | injected by Netlify | The only trusted AI endpoint and credential. A personal `ANTHROPIC_API_KEY` is never used. |
| `ANTHROPIC_MODEL_OPUS`, `ANTHROPIC_MODEL_SONNET`, `ANTHROPIC_MODEL_HAIKU` | functions only | Rowan (not secret) | The class model for each agent family; must be a Claude id of that family, or drafting for it stays off. |
| `GITHUB_TOKEN` | functions only, secret | Rowan (production only) | Fine-grained, this repository only, Contents read/write. |
| `AGENT_DAILY_SPEND_CAP_USD`, `ANTHROPIC_PRICE_IN_PER_MTOK`, `ANTHROPIC_PRICE_OUT_PER_MTOK` | functions only | optional | Estimated daily cap for drafts (default USD 1.00) and the per-million-token prices used for that estimate (defaults 5 and 25). |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | functions only, secret | not set | Test keys only, if ever enabled. |
| `PAID_ACTIONS_ENABLED` | functions only | leave unset | Off. Gates test-mode card checkout only; it does not control Claude drafting. |

There is no Supabase service-role, secret or admin key, no personal Anthropic key and no Netlify personal access token anywhere in this project. **Rowan enters every secret** in the provider's settings; agents never ask for secrets in chat and never write them to files.

### Deploying
`netlify.toml` runs `npm test && npm run build`, publishes `dist`, and sets the security headers. The class deployment uses production deploys from `main` only, with **Deploy Previews and branch deploys turned off** in the Netlify UI.
