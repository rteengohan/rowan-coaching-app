# Step 12 contributions and hand-offs

Maren (orchestrator) wrote the wave plan, but this run gave the orchestrator no Agent tool. The top-level Claude Code session therefore dispatched the repository agents from `.claude/agents/` on Maren's behalf, as Rowan's brief allowed. Each row below is one actual subagent run, with its own hand-off contract.

| Wave | Agent | Task | Files | Verified by the author | Reviewer |
|---|---|---|---|---|---|
| 0 | Maren (orchestrator) | Wave plan, repo confirmation, runner bug diagnosis | `docs/step-12-plan.md` (written up by the session) | `git log` and `gh api` showed main at 0f4a395 | Rowan |
| 0 | Ines (software-architect) | Vite + React + TS scaffold, route table with fail-closed guard, domain types, demo-store contract | `package.json`, `vite.config.ts`, `src/app/routes.tsx`, `src/domain/types.ts`, `src/demo/store-contract.ts`, `netlify/functions/_shared/contracts.ts`, `tests/unit/smoke.test.ts` | `npm ci && typecheck && test && build` all exit 0; 6/6 tests | Vera |
| 1 | Odile (supabase-auth-engineer) | Fixed the DB runner's false pass on zero, missing, failing or erroring tests | `supabase/tests/run-local-mock.sh`, `selftest-runner.sh`, `RESULTS.md` | 89 passed / 0 failed (local mock); self-test 4/4 bad cases rejected | Vera |
| 1 | Nell (netlify-engineer) | `netlify.toml` (tests before build, CSP, no-cache SW, SPA fallback), local functions server for e2e, README setup | `netlify.toml`, `tests/support/functions-server.mjs`, `README.md` | TOML parsed; server self-test 8/8 | Vera |
| 1 | Dalia (coaching-product-specialist) | Exactly 3 check-in questions + schema, fictional seed week, 90-second demo guide | `content/checkin-questions*.json`, `src/demo/seed.ts`, `tests/unit/checkin-content.test.ts`, `docs/demo-guide.md` | No shell: tests written, run later by Ines and Quinn | Wren |
| 1 | Juno (media-video-engineer) | Capture sheet (sample clip, file-input video/photo, on-tap voice), preview, local media store, original CC0 sample clip | `src/capture/*`, `public/media/*`, `scripts/make-sample-clip.mjs`, `tests/unit/capture.test.ts` | Clip plays in Chromium (5 s, 49,915 bytes); 6/6 capture tests; sample attach never calls getUserMedia | Kai |
| 1 | Sable (ui-designer-apple-liquid-glass) | Design tokens (light and dark, glass with solid fallback, 44 px targets), UI kit (Button, Card, Sheet, ProgressRing, StatusBadge, Field), original app mark SVGs | `src/styles/*`, `src/ui/*`, `public/icons/*.svg`, `tests/unit/contrast.test.ts` | No shell; the session ran the contrast test: 18/18 pass | Wren |
