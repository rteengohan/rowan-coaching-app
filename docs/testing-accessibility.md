# Testing and accessibility

*Checked 2026-12-10 · Sources: [WCAG 2.2 SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [WCAG 2.1 SC 2.5.5](https://www.w3.org/WAI/WCAG21/Understanding/target-size.html), [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing)*

## Accessibility target: WCAG 2.2 AA

- **Target size:** AA requires at least **24×24 CSS px** (2.5.8). We design to **44×44 px** (the 2.5.5 AAA size), because people tap between sets with sweaty hands.
- Visible focus, labels on every control, no meaning carried by colour alone, captions or transcripts where feasible for voice notes, respect for `prefers-reduced-motion` and text scaling, and contrast checked on frosted or glass surfaces.

## Test layers

| Layer | Tool | Covers |
|---|---|---|
| Unit | Vitest | Serving math, unknown-value totals, the agenda roll-up rule, the unused-month estimate (4- and 5-call months), reminder due/skip/quiet-hours/dedupe, time-zone display |
| Integration | Vitest plus a local Supabase | RLS: client A ≠ client B, group member isolation, coach-only routes, storage policies |
| Agents console | Vitest with a mocked GitHub API | Non-admin is refused. Diff-hash mismatch, denied path, stale file version and rate limit are each blocked with nothing committed. A double approval gives exactly one commit. `force:false` is used. |
| End-to-end | Playwright (iPhone and Pixel emulation) | **The 90-second handoff**, demo reset, offline draft plus retry without duplicates, Stripe test checkout plus the webhook |
| Accessibility | `@axe-core/playwright` (`AxeBuilder().withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'])`) | Every main screen in both views, with zero serious or critical violations |
| Manual device | Real iPhone and Android | Install, standalone storage, camera and mic, push, video embed |

Run Playwright with `--trace off` by default. Tests and screenshots use fictional data only.
