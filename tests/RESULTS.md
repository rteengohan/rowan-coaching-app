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
