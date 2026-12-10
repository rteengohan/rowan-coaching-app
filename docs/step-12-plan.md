# Step 12 plan: build and test the installable PWA

Author: Maren (orchestrator), 2026-12-10. The orchestrator subagent had no Agent tool in this run, so the top-level Claude Code session dispatches each wave on Maren's behalf. The actual contributors are recorded in `docs/step-12-contributions.md`.

## Shared rules (every agent)
- Repo: `/home/user/rowan-coaching-app`. Edit **only the files you own** (listed per task below). If you need a dependency added to `package.json` or a route wired in `src/app/routes.tsx`, say so in your hand-off. Ines owns both files and integrates after each wave.
- Stack (D4): Vite + React + TypeScript. Netlify Functions v2 (`netlify/functions/*.mts`, Web `Request` → `Response`). Vitest for unit tests, Playwright + @axe-core/playwright for e2e.
- Supabase (D23): only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` (mapped into the browser by an explicit Vite `define`) plus the signed-in user's own JWT. No service-role, secret or admin key anywhere.
- D25: unshared drafts are private, even from the coach. D26: the Agents console may only change `content/checkin-questions.json`. D27: no AI on client data. D28: no ml→g conversion, and unknown nutrients stay unknown (never 0).
- Privacy: fictional records only (for example "Juniper Vale", `example.com`). No real person's personal details. No model identifiers in code, comments or docs, except that the Agents console reads each agent's `model` field from `.claude/agents/*.md` at runtime.
- No live side effects: no paid APIs, no real messages or email, no provider-setting changes, no Netlify site or deploy. Anthropic, GitHub, Stripe, Netlify and email are tested with **fakes only**. Paid actions default to disabled (`PAID_ACTIONS_ENABLED` unset = off).
- Every capability shown in the UI carries an honest label: Live / Sandbox/Test / Needs account / Needs device test / Needs owner approval.
- Public demo: works signed out, with no camera, no card and no Claude credits. Its Client/Coach switch is a demo UI value only and is **never** an auth role. Protected routes (`/app/*`, `/agents`) fail closed.
- Playwright: Chromium is preinstalled. Do not run `playwright install`. If the bundled browser does not match the installed @playwright/test, launch with `executablePath: '/opt/pw-browsers/chromium'`. Pass `--trace off`.
- Do not commit or push; the session integrates and commits each increment.
- End with the hand-off contract: **Changed / Verified (real commands + real output) / Status label / Risks / Decisions for Rowan / Next owner + reviewer.** List decisions; never make them.

## Wave 0: scaffold (Ines; reviewer Vera)
Owns `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/app/routes.tsx`, `src/domain/types.ts`, `src/demo/store-contract.ts`, `netlify/functions/_shared/contracts.ts`, `vitest.config.ts`, `tests/unit/smoke.test.ts`. Done when: `npm ci && npm run build && npm test` exit 0, and the scripts `test`, `build`, `test:e2e` and `test:db` exist.

## Wave 1: demo slice (parallel)
| # | Owner | Owns | Done when |
|---|---|---|---|
| 1 | Dalia | `content/checkin-questions.json` (exactly 3: win, obstacle, next action), `content/checkin-questions.schema.json`, `src/demo/seed.ts`, `docs/demo-guide.md` | Schema test passes, exactly 3 questions, fictional data only |
| 2 | Ines | `src/domain/handoff.ts`, `src/demo/store.ts`, `tests/unit/handoff.test.ts` | Drafts are hidden from the coach, sharing is idempotent per UUID, reset restores the seed |
| 3 | Sable | `src/styles/*`, `src/ui/*`, `public/icons/*`, `tests/unit/contrast.test.ts` | Contrast ≥ 4.5:1 for text and ≥ 3:1 for UI in light and dark; targets ≥ 44 px |
| 4 | Wren | `src/app/Shell.tsx`, `src/pages/Home.tsx`, `src/pages/demo/*`, `src/copy/strings.ts` | Handoff capture in ≤ 3 taps, with empty and error states; works signed out with no camera |
| 5 | Juno | `src/capture/*`, `public/media/*`, `tests/unit/capture.test.ts` | A sample clip attaches with no camera permission, and its preview plays |
| 6 | Kai | `public/manifest.webmanifest`, `public/sw.js`, `src/pwa/*`, `src/pages/Install.tsx`, `tests/unit/outbox.test.ts` | Offline reload serves the shell, drafts survive reload, a retry never duplicates; the service worker never caches API, auth or media responses |
| 7 | Odile | `supabase/tests/run-local-mock.sh`, `supabase/tests/selftest-runner.sh`, `supabase/tests/RESULTS.md` | The real suite passes; an empty test file or a failing file makes the runner exit non-zero |
| 8 | Nell | `netlify.toml`, `tests/support/functions-server.mjs`, `README.md` | The build runs tests first; headers and CSP set; `sw.js` served no-cache; SPA fallback excludes `/guide/` |
| close | Quinn | `playwright.config.ts`, `tests/e2e/*` | The full handoff passes on phone and desktop, plus reload, reset, isolation, offline, and 0 serious or critical axe violations |

## Wave 2: the rest of the class functionality (parallel)
Odile: auth (`src/auth/*`, `src/pages/auth/*`, `src/app/RequireAuth.tsx`, `netlify/functions/_shared/auth.mts`) · Arlo: Agents console (`netlify/functions/agents-*.mts`, `_shared/console-guards.mts`, `src/pages/AgentsConsole.tsx`) · Basil: food (`netlify/functions/food.mts`, `src/food/*`, `src/pages/Food.tsx`) · Hollis: payments (`src/payments/*`, `checkout.mts`, `stripe-webhook.mts`, `src/pages/Payments.tsx`) · Tess: reminders (`src/reminders/*`, `reminders-dispatch.mts`, `src/pages/{Schedule,Notifications}.tsx`) · Wren: Workout, Goals, Challenges, WeighIns, Messages pages · Dalia: CheckIn, CoachAttendance pages · Juno: `src/video/*` · Tobin: generated team data · Sable: How it works, Resources, Team pages and `public/guide/`.

## Wave 3: review, QA, close
Peer reviews use the pairs in CLAUDE.md. Quinn runs everything and records verbatim results in `tests/RESULTS.md`. Maren updates the docs and the step report.
