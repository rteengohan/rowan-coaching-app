# Test results (Quinn), 2026-12-10

Status: Sandbox/Test (local server `tests/support/functions-server.mjs`, Chromium emulation only; Needs device test on real iPhone/Android).

## Commands and verbatim summary lines
- `npx playwright test --trace off` (both projects): `52 passed (31.9s)`
- `npx playwright test --trace off --project=phone`: first run `1 failed / 25 passed (41.0s)` (failing test name not captured; Ines was editing src/demo concurrently and dist may have been rebuilt). Reruns x3: `26 passed (20.8s)`, `26 passed (19.4s)`, `26 passed (20.1s)`. Treat as one unexplained flake.
- `npx playwright test --trace off --project=desktop`: `26 passed (19.9s)`
- `npm test`: `Test Files  10 passed (10)` / `Tests  95 passed (95)`

## Handoff timing
HANDOFF_ELAPSED_MS 1249 / 1301 / 1375 (phone), 1524 (desktop). Limit 90000.

## axe
Serious/critical violations: 0 on / , /demo/today, capture sheet, /demo/inbox (1 item), /demo/agenda, /install, /agents, light and dark, both projects. No violations of any impact were printed.
Note: first a11y attempt failed with "Execution context was destroyed" (test bug: scan ran during a navigation); fixed by waiting for networkidle and main before scanning.

## App bugs
None found.

## Increment 2 (integrated build), 2026-12-10
- `npm run typecheck`: exit 0
- `npm test`: `Test Files  20 passed (20)` / `Tests  351 passed (351)`
- `E2E_PORT=8933 npx playwright test --trace off` (phone + desktop): `106 passed (39.0s)`. In the run before it, the phone "dark › open capture sheet" axe test timed out once; the phone a11y rerun gave `14 passed`. Recorded as a flake.
- Function routes return JSON, never the SPA: `/api/agents/{list,propose,approve,reject,deploy-status}` → 401, `/api/checkout` → 401, `/api/stripe-webhook` → 503 not_configured, `/api/food?barcode=abc` → 400; `/api/food?barcode=3017620422003` → 502 JSON here, because this container's egress blocks world.openfoodfacts.org (403 at the proxy). Fixture-tested only: Sandbox/Test.
- `bash supabase/tests/run-local-mock.sh`: `113 passed, 0 failed (NOT a real Supabase database)`; self-test: `4 of 4 bad cases correctly rejected`
- Secret scan: clean (323 files). No-privileged-keys scan: PASS (314 files). `dist/` contains no secret variable names.
- Resources links: 200 for the repo, the step-guide artifact, Apple HIG, and the Claude Messages and subagents docs; the other 11 were blocked by this container's network (not verified, not known broken).
- Not done here: real iPhone/Android, WebKit, live Supabase/GitHub/Stripe/Netlify, live Open Food Facts.

## Steps 13–15 prep release (branch only, not on main), 2026-12-10
- `npm run typecheck`: exit 0
- `npm test`: `Test Files  22 passed (22)` / `Tests  378 passed (378)` (new: `console-gateway.test.ts` 23, `app-home.test.tsx` 2, plus draft-limit, spend and deploy cases in `console-core.test.ts`)
- Additive fourth-question check: with a temporary fourth question appended to `content/checkin-questions.json`, `npx vitest run` gave `Tests 376 passed (376)`; the file was restored (original three questions unchanged).
- `E2E_PORT=8934 npx playwright test --trace off`: `106 passed (40.4s)`
- `bash supabase/tests/run-local-mock.sh`: `113 passed, 0 failed (NOT a real Supabase database)`
- Secret scan clean (325 files); no-privileged-keys PASS (316 files); `dist/` contains no gateway, GitHub or Stripe variable names.
- All AI Gateway, GitHub and production-stamp behaviour is tested with fake fetch only. No live call was made.

## Steps 13–15 release-blocker fixes (branch only), 2026-12-10
- Gateway trust from the injected gateway URL only (no `*.netlify.app` wildcard), gateway-only key, explicit validated per-family models (no runtime listing), `tool_choice: auto` (never forced), no thinking, single request.
- `npm run typecheck`: exit 0
- `npm test`: `Test Files  22 passed (22)` / `Tests  382 passed (382)`
- `E2E_PORT=8935 npx playwright test --trace off`: `106 passed (38.5s)`
- `bash supabase/tests/run-local-mock.sh`: `118 passed, 0 failed (NOT a real Supabase database)` (5 new draft-slot RLS checks against the unchanged migration); self-test `4 of 4 bad cases correctly rejected`
- Secret scan clean (326 files); no-privileged-keys PASS (317 files); `dist/` has no gateway, Anthropic or GitHub variable names; `content/checkin-questions.json` unchanged.

## Rebrand to "Just Keep Rowan Fitness" (2026-12-10)
- `npm run typecheck`: exit 0; `npm test`: see the commit message for the final counts.
- Header measured in Chromium at 320, 390, 768, 820, 1024 and 1280 px on `/` and `/demo/today`: no horizontal scroll and no overlap between the brand and the nav; 44 px nav targets kept. Tablet widths (48–64rem) use a two-row header.
- Full Playwright runs: the first overlapped a local measuring script (2 timeouts); a clean rerun had 1 phone timeout; the phone handoff spec repeated 3× passed 21/21; the final full run passed 106/106. Recorded as load flakes.
- `content/checkin-questions.json` unchanged from a670dcc (three original questions).

## Design and copy overhaul (Mira and Jules), branch only, 2026-12-10
- How the specialists ran: Mira's implementation ran as a bounded general-purpose worker instructed to load `.claude/agents/fitness-product-designer.md`, its skills and knowledge folder (the new agent types were not loadable until the session refreshed). Jules's copy pass and Mira's final review were dispatched natively as `fitness-ux-writer` and `fitness-product-designer`.
- `npm run typecheck`: exit 0. `npm test`: `Test Files  23 passed (23)` / `Tests  393 passed (393)`.
- Final full run `E2E_PORT=8979 npx playwright test --trace off`: `112 passed (41.6s)` (106 earlier plus the new `today-layout.spec.ts`, which also passed 24/24 on 4 repeats).
- Native review by Mira: ship, no blocker. Follow-ups: show the clip poster on the Today exercise card too (it appears in capture, inbox, agenda and with replies), and tidy "Reset sample week" wrapping to three lines at 320 px.
- Phone reach at 390 x 844 (Today, first view): Log set bottom 559 px, Ask Rowan bottom 645 px, tab bar top 780 px (before: Log set about 1214 px).
- Screenshots inspected (local only, not published): Home and Today at 320, 390, 768, 1280 px in light and dark; no sideways scroll at any width.
- `validate-agents`: OK, 18 agents; `claude plugin validate`: passed. Secret scan clean (346 files); no-privileged-keys PASS (337 files). `content/checkin-questions.json` unchanged from dcf073e. No backend, auth, domain or storage files changed.

## Ellis (coaching-finance-analyst) added, 2026-12-10
- `node knowledge/agent-builder/examples/validate-agents.mjs`: OK, 19 agents. `claude plugin validate .claude/agents`: passed. Registry tests: 58 passed.
- `node knowledge/coaching-finance-analyst/examples/pilot-model.mjs` (estimates from supplied rates): participant-minutes 1200, video overage $0, clip 15 MB, 540 MB per 4-week period, 1.85 periods until 1 GB, deploy credits 120 of 300, card fee $6.83 on $225 and $3.20 on $100.
- Ellis's review ran as a bounded general-purpose worker on the exact saved brief (the native type was not loadable mid-session): video inside the included minutes but with no automatic cap; cloud clips would fill 1 GB in about 7 weeks; actual spend unknown (no invoices). Decisions for Rowan: clip retention, any video cost and price lift, spend alerts, the reward.
- Hollis peer review (native `payments-engineer`): approve, no blocking findings; the fee assertion and rate date were added as suggested.

## Coaching workflows prototype (branch only, fictional on-device data), 2026-12-10
- `npm run typecheck`: exit 0. `npm test`: `Test Files  24 passed (24)` / `Tests  408 passed (408)` (new: `coaching-workflows.test.ts`, 15 tests: routine isolation, actual vs prescription, correction and Undo, no inferred load, draft-only discard, no sibling-draft exposure, unknown calories, future-day refusal, client-scoped scoring, aliases-only leaderboard, once-only reward, video boundary with a fake provider).
- Full Playwright (phone + desktop): `136 passed (59.7s)`, including `workflows.spec.ts` (routine assign → actual lb sets → correct → reload → Undo → set-linked question in the inbox; What Would Rowan Do? preview, private draft stays private, send with context; challenge opt-in, future day disabled, aliases-only board; sessions: no fake call, package tracked without charge) and axe scans of /demo/routines, /demo/challenge, /demo/sessions and /demo/food in light and dark. After the final copy fixes, the workflows, today-layout and handoff specs passed `28 passed`.
- No sideways scroll on the new pages at 320, 390 and 1280 px in light and dark.
- Isolation fix found by the tests: Progress counted other pilot clients' challenge days; now client-scoped.
- validate-agents OK (19 agents); plugin validate passed; secret scan clean (364 files); no-privileged-keys PASS (355 files); `content/checkin-questions.json` unchanged; no `netlify/`, `supabase/` or `src/auth/` changes.

## Coach media exact-path fix and native Ellis check, 2026-12-10
- Finding: `private.coach_can_read_media` allowed any object in a shared item's folder. Forward migration `supabase/migrations/20261210000600_coach_media_exact_path.sql` now also requires `items.media_path = object_name` (same signature and grants). Not applied to any live database.
- New local section `supabase/tests/06-coach-media-exact-path.test.sql`. Without the migration, the sibling assertions fail (`123 passed, 5 failed`). With it: `bash supabase/tests/run-local-mock.sh` gives `134 passed, 0 failed (NOT a real Supabase database)`, including Vera's extra negatives (no media_path, cross-folder path refused, re-pointed path). Self-test 4 of 4.
- Vera (native `security-engineer`): approve, no blocking findings; her two suggested test additions were made.
- Ellis (native `coaching-finance-analyst`, now loadable): the top cost risk is unknown real clip size and the behaviour past the free 1 GB (no overage or hard-stop detail in the supplied rates). 4-week storage estimates for the pilot: keep 4 weeks 540 MB; delete 14 days after the call about 270 MB; delete after review about 135 MB. Egress is not the constraint. Decisions for Rowan: backend or on-device only, retention, a clip-size cap with a short measurement, a paid-tier trigger.

## Meal-to-meeting flow (development branch, local simulation), 2026-12-11
- Built in `src/pilot/Journal.tsx` with `Pilot.tsx` and `planner.ts` wiring: photo first; meal type (breakfast, lunch, dinner, snack, tracker screenshot) and time; multiple snacks; thumbnails sorted by time; tracker screenshots never add to totals; unknown calories stay unknown; no entry until content exists; a private per-meal "What would Rowan do?" with optional numbers and a later "What I chose"; "Save for my next 1-on-1" (stable id, never duplicated, never a group) with "Back to meal"; delete or clearing a meal withdraws its call note. Nothing is sent or synced.
- `npm run typecheck`: exit 0. `npm test`: `Test Files  34 passed (34)` / `Tests  477 passed (477)` (new `pilot-meal-question.test.tsx`, 8 tests; `pilot-journal.test.tsx` selectors updated to the new labels, assertions kept).
- `npm run build`: passed. Full Playwright: `138 passed (54.7s)`, including the new `tests/e2e/meal-flow.spec.ts` at 390 x 844 (cancel leaves nothing, reload keeps the question, saved for the 1-on-1, Back to meal lands on the exact item, no sideways scroll, the sample scope doesn't see practice data).
- Reviews actually run (native, read-only, this feature only): Jules (`fitness-ux-writer`): pass, 3 wording fixes applied plus an explicit "never shown in group sessions". Vera (`security-engineer`): pass, no blocking; both notes fixed (withdraw on clearing a meal, report a failed withdraw; `Object.hasOwn` type check) with a test.
- Agent validator OK (21 agents); secret scan clean (413 files); `content/`, `supabase/` and `netlify/` unchanged.

## Auth event ordering fix (development branch), 2026-12-11
- Simulated stale-identity bug in `src/auth/AuthProvider.tsx` (mocked Supabase; no real accounts or data): a slow profile could overwrite a sign-out or a later account, a late initial `getSession` could overwrite a newer sign-in, and the previous account stayed rendered while a new profile loaded.
- Fix: a monotonic sequence assigned at event receipt (and to the initial read when requested); only the newest may write. Sign-out clears identity at once; a different account shows "loading" with no role until its own profile arrives; same-account token refresh keeps the verified profile with no new query; profile queries stay deferred outside the auth callback; errors sign out; unmount unsubscribes and ignores late results. Role checks unchanged.
- New `tests/unit/auth-provider-order.test.tsx` (6 tests): all 6 fail on the previous file, all pass with the fix.
- `npm run typecheck`: exit 0. `npm test`: `Test Files  35 passed (35)` / `Tests  483 passed (483)` (one run showed a timing flake in `pilot-set-question.test.tsx`, which doesn't use auth; it passed 3/3 alone and the full suite reran green). Build passed. Playwright: `138 passed (54.2s)` incl. auth-guard checks.

## Auth: revalidate the same account's profile (development branch), 2026-12-11
- Regression in the previous fix: a same-account token refresh or user update kept the cached profile (or a null from a transient failure) for the whole session.
- Fix in `src/auth/AuthProvider.tsx`: same-account events keep the current profile on screen (no loading flash, forms stay mounted), then revalidate through the same deferred, sequenced read. A failed read returns null, clearing privileged flags; the next successful read restores the role. Server checks unchanged.
- `tests/unit/auth-provider-order.test.tsx` now has 8 tests: the refresh test requires no flash, no query inside the auth callback, a deferred revalidation and eventual role revocation; new tests cover failure then recovery, and a delayed same-user revalidation that cannot overwrite a sign-out or account B. Against the previous provider, 2 of the 8 fail; with the fix, all pass (6 repeated runs of the file).
- Relevant tests (auth order, guard, verify-user, app home): `26 passed`. Full unit suite: `Test Files  35 passed (35)` / `Tests  485 passed (485)` (twice). `npm run typecheck`: exit 0. Build passed.

## Assignment-bound client shares (Q23 pilot), development only, 2026-12-11
- New forward migration `supabase/migrations/20261211000100_assignment_bound_shares.sql`, **not applied to any database**. Server-generated `grant_id` per assignment instance (changes on A->B, B->A and remove/re-add); explicit `item_shares` (snapshot text plus one exact photo path) and `share_replies` under RLS; the old visibility-based coach access retired (no rows touched); exact-path coach media; shared photos locked against overwrite while live; RPCs `my_coach`, `share_question`, `withdraw_share`, `reply_to_share`. Contract: `docs/client-share-api.md`.
- Local throwaway PostgreSQL 16 only (each run used a fresh `rowan_q23_<time>` database, confirmed absent first and dropped after). `bash supabase/tests/run-local-mock.sh`: `200 passed, 0 failed (NOT a real Supabase database)`. New section 07: 62 checks. Sections 03, 04 and 06 adapted: their former positive coach-access assertions now require an explicit share (03, 06) or assert the legacy flag grants nothing (04); every negative assertion kept.
- Vera (native `security-engineer`, read-only): pass, no blocking; both notes applied (own-folder prefix check; overwrite lock with tests).
- Not proven here: real Supabase Auth JWTs and the Storage API (signed URLs, uploads) are mocked.

## Login quality milestone (development branch, mocked), 2026-12-11
- `src/auth/authUrl.ts`: reads the PKCE code and provider errors; one exchange per code (React StrictMode safe); scrubs code, error and flow parameters in `finally` while keeping the route, other parameters and history state. `detectSessionInUrl: false` and manual PKCE unchanged.
- AuthCallback: no code, a provider error, a failed exchange or no returned session is a failure (no fallback to an older session). ResetPassword: requires a fresh exchange with `redirectType: "recovery"` and the same account at submission; refuses a regular sign-in result, a changed account or no session. Sign-out errors (thrown or SDK-returned) propagate; Account stays put with a retry. SignUp handles an issued session and confirmation required. Sign-in and sign-up copy explain the personal client account versus roles Rowan sets up; no role choice or extra data.
- New `tests/unit/auth-pages.test.tsx` (13 tests, mocked Supabase, synthetic users): 8 fail against the previous code, all pass now.
- `npm run typecheck`: exit 0. `npm test`: `Test Files  36 passed (36)` / `Tests  498 passed (498)`. Build passed. Playwright auth-guard and routes specs: `64 passed`.

## 2026-12-14: private meeting Join link (dev branch)

- Change: optional https-only meeting link on 1-on-1 and group calendar events (`src/pilot/planner.ts` `safeLink`, `Editor.tsx`, `Pilot.tsx`). The appointment view shows **Join call** (new tab, `noopener noreferrer`) or "No meeting link yet". Group sessions also say private questions, meals and clips are never shared there. The link is stored on this device only. Status: **Sandbox/Test** (device-local; no video provider connected).
- Tests: `tests/unit/pilot-meeting-link.test.ts` (accepts https Meet/Zoom; refuses `javascript:`, `data:`, `http:`, credentials, bare hosts, >500 chars; `readPlan` distrusts unsafe links or links on workouts), `tests/e2e/meeting-link.spec.ts` (phone 390×844), and the updated group assertion in `tests/unit/pilot-planner.test.tsx`.
- Verified: `npm run typecheck` 0 errors; `npm test` 37 files / 508 tests passed; `npm run build` OK; `npx playwright test --trace off` 140 passed; secret scan clean (421 files); privileged-key scan PASS (409 files); `content/checkin-questions.json` unchanged vs `origin/main`.
