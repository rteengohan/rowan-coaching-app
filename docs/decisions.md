# Design decisions (ADR log)

*Started 2026-12-10. Status values: **Accepted** (from the owner's brief or a hard constraint) and **Proposed** (to confirm at the architecture step).*

| # | Decision | Status | Why |
|---|---|---|---|
| D1 | Work in the new repo `rteengohan/rowan-coaching-app` on `main`, with its **own new Netlify project**. Don't reuse the other assignments' Netlify projects. | Accepted | Owner instruction. The consulting project is a separate assignment. |
| D2 | The repo is public, so it holds only the class-safe spec. The raw brief, real client content and secrets never get committed. | Accepted | Privacy |
| D3 | Installable, mobile-first **PWA**, not native apps | Accepted | Assignment |
| D4 | Stack: Vite + React + TypeScript front end. Netlify Functions in TypeScript. Supabase (Postgres, Auth, Storage). | Proposed | Fits Netlify, typed shared models, a large ecosystem |
| D5 | **Demo mode is fully client-side.** Fictional seed data in IndexedDB, a client/coach switch, and *Reset demo*. It makes no backend writes and grants no real role. | Accepted | A grader needs no sign-in, and real roles stay protected |
| D6 | Real roles come from server-set claims and **RLS on every table and bucket**. The coach role belongs to Rowan only. | Accepted | Security and group isolation |
| D7 | Every capture item gets a **client-generated UUID**, used as the DB key and the storage path, so retries are idempotent | Accepted | No lost or duplicated items |
| D8 | Media uploads go **straight to Supabase Storage** (signed or TUS resumable), never through functions | Accepted | 6 MB function payload limit, and resumability |
| D9 | Open Food Facts **v3**, read-only, through a caching Netlify Function proxy that sets the User-Agent | Proposed | v2 is deprecated, the UA is required, and OFF asks for caching. Revisit per-IP limits for the pilot. |
| D10 | Unknown nutrients stay `null` and show as "unknown". Log entries store a nutrient snapshot. | Accepted | Owner requirement and data integrity |
| D11 | Hosted **Stripe Checkout, test mode**. `mode: payment` by default, subscription only by explicit opt-in. Paid only via a verified webhook. Idempotency keys plus event dedupe. | Accepted | Owner requirement and Stripe guidance |
| D12 | Zelle is client-reported and coach-verified, with no automation | Accepted | Zelle has no API here |
| D13 | Unused-month estimate is coach-only, ambiguous cases are flagged, and Rowan decides refunds | Accepted | Owner requirement |
| D14 | Reminders: one **15-minute scheduled dispatcher**. Re-check completion at send time. Local time, quiet hours, preferences, and a unique dedupe key. In-app first, then Resend test inbox, then Web Push later. | Proposed | Netlify's 30 s scheduled limit and correctness |
| D15 | Video behind a `VideoProvider` interface. Daily Prebuilt is the first candidate, with a Zoom link fallback per meeting. | Proposed | Least code for private and group calls. Pricing still unverified. |
| D16 | Agents console (class flow, per the published guide): the **single super admin** (Rowan) sees the proposed diff and **approves once**. A server function rechecks authorization, allowed paths, expected file version and rate limits, then commits **directly to `main`** (fast-forward only), which triggers a **production** Netlify deploy. Tests run in the production build, plus an audit log and rollback. *Replaces the earlier preview-PR, two-approval draft.* | Accepted | Matches the course's required flow, and the explicit approval is kept |
| D17 | Claude model `claude-opus-5-5` via `@anthropic-ai/sdk` on API version `2026-10-21`, with structured outputs. No sampling params. | Proposed | The current default model and API rules |
| D18 | Accessibility target WCAG 2.2 AA, with 44 px touch targets. axe runs in CI. | Accepted | Usability between sets |
| D19 | Plan prices live in a single config: USD 225 individual and USD 100 group per month, editable | Accepted | Owner requirement |
| D20 | Times are stored in UTC, with an IANA zone per user and per meeting. Times always display with the zone named. | Accepted | Time-zone conflicts |
| D21 | **Netlify Deploy Previews are turned off** for the class deployment (Project configuration › Developer settings › Continuous deployment › Branches and deploy contexts › Configure). Only production deploys from `main`. Not changed yet: it gets set when the project is created. | Accepted | Required class flow. No unreviewed preview URLs. |
| D22 | Open Food Facts **v3.6** `nutrition` schema: use `aggregated_set.nutrients.<n>.value` where `source` is `manufacturer` or `packaging`. Never use `value_computed` as the declared value. Values with `source: "estimate"` (modifier `~`) are labelled as estimates and not counted in totals by default (Q16). The legacy `nutriments` fields are kept as a fallback. | Proposed | Verified on live v3.6 responses, 2026-12-10 |
