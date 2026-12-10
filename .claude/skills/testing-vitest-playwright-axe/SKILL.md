---
name: testing-vitest-playwright-axe
description: "Use when writing or reviewing tests: which layer tests what, how to prove retries don't duplicate, and how to run Playwright and axe for this project."
---

# Testing

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest (or `node --test` for knowledge examples) | Pure modules: serving math, agenda roll-up, unused-month estimate, reminder rules, diff hashing |
| Integration | Vitest plus a local Supabase | RLS positive and negative cases, storage policies |
| E2E | Playwright with iPhone and Pixel emulation | The **90-second handoff**, demo reset, offline draft retry, Stripe test checkout |
| Accessibility | `@axe-core/playwright` | Every main screen in both views |

- Run Playwright with `--trace off` unless debugging.
- Every retryable operation gets a "do it twice → one effect" test.
- Use fictional data only in fixtures and screenshots.
- Report failures verbatim. Never skip or disable a test to get green.
