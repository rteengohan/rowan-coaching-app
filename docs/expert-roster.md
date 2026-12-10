# Expert roster: the AI agent team

*Updated December 10, 2026. The local team has 21 Claude Code agents, including Dream for coaching experiments, Arden for business risk, Mira for design, Jules for wording and Ellis for cost. See [agent profiles](agent-brains.md) and [coordination rules](../CLAUDE.md).*

## Ground rules for every agent

1. Work only in `rteengohan/rowan-coaching-app` on `main`, with this repo's own Netlify project. The earlier consulting-team project is a separate assignment.
2. Use **public technical material** (official docs, this repo's `docs/`) and **fictional records** only. Never put client records, messages, payments, media, credentials or the private brief into an agent's context, the code, logs or screenshots.
3. Secrets live in provider settings (Netlify, Supabase, Stripe and so on), entered by the owner. Never commit them.
4. Label every capability honestly: Live, Sandbox/Test, Needs account, Needs device test or Needs owner approval.
5. The handoff MVP comes first (see [coaching-workflow.md](coaching-workflow.md)).

## Roster

| Agent ID | Job | Owns / delivers | Done when |
|---|---|---|---|
| `orchestrator` | Plans each step and routes the work to the right agent. Keeps `docs/` current and enforces the ground rules and stage gates. | Step plans, task breakdown, status of each stage, the final step report | Every step ends with pushed, verified work and an honest status |
| `agent-builder` | Creates and updates agent definitions from this roster (prompts, tools, boundaries). Adds the **Supabase authentication specialist in Step 11**. | Agent definition files, the shared-skills map | Each agent has a clear scope, inputs, outputs and forbidden data |
| `software-architect` | Picks the stack and module boundaries: data model, RLS model, API routes, demo-mode architecture, offline outbox | Architecture doc, schema, ADRs in [decisions.md](decisions.md) | The schema supports the handoff MVP and group isolation, and every decision is recorded |
| `coaching-product-specialist` | **Product specialist.** Turns the class-safe spec into user stories, acceptance criteria and the fictional seed week. Guards the scope (fitness and habit support, not medical). | Stories, acceptance tests, demo script, fictional seed data | The 90-second demo script passes on the deployed demo |
| `open-food-facts-integrator` | Barcode lookup via the OFF v3 proxy, normalization, serving math, unknown handling, attribution, caching and rate limits | `/api/food` function, the serving-math module and its tests | Real barcodes resolve, unknowns show as unknown, and attribution is visible |
| `pwa-mobile-engineer` | Manifest, service worker, install UX on iPhone and Android, offline outbox, mobile-first layout | PWA shell, install sheet, IndexedDB outbox | Lighthouse installable. An offline draft survives and retries without duplicates. Device test is listed. |
| `media-video-engineer` | **Media/video specialist.** Capture (photo, video, voice), preview, retake, resumable upload, playback, the embedded video provider and the Zoom fallback | Capture components, upload pipeline, `VideoProvider` | Interrupted uploads resume, no duplicates, and a call can be joined or the fallback used |
| `payments-engineer` | **Payments specialist.** Plans config, Stripe Checkout test mode, the webhook, idempotency, Zelle report/verify, payment states, the unused-month estimate | Checkout and webhook functions, the payments ledger, the estimate module | Test payments verify only via the webhook, retries are safe, all states are covered |
| `reminders-notifications-engineer` | **Reminder specialist.** Scheduled dispatcher, local time and quiet hours, channel preferences, dedupe, stop-on-complete, notification center, opt-in test email, coach follow-up list | Dispatcher module, scheduled function, notifications UI | Unit tests prove the skip, defer and dedupe rules. Email goes only to the test inbox. |
| `security-engineer` | Threat model, RLS policies and tests, secret handling, storage policies, demo/real role separation, Agents console guardrails, privacy review of the public repo | Security checklist, RLS test suite, review sign-off | Cross-client and cross-group access tests pass, and no secrets or private data are in the repo |
| `agent-console-engineer` | The protected Agents page (class flow): proposal function (Claude), diff view, **one explicit super-admin approval**, server rechecks (authorization, allowed paths, expected file version, rate limits), a direct commit to `main`, Netlify production deploy status, audit log | `/agents` UI and its functions | A fictional change goes request → diff → approve once → commit to `main` → production deploy, with a rollback path. All 9 acceptance criteria pass. |
| `ui-designer-apple-liquid-glass` (**Sable**) | Visual language: translucent "glass" layers, depth, motion and typography, legible over content, with dark and light modes | Design tokens, component visuals | Contrast passes on every glass surface, and it looks good on a phone at arm's length |
| `ux-designer-apple-hig` (**Wren**) | Interaction design per Apple HIG: one obvious *Ask Rowan*, ≤ 3-tap capture, navigation, empty and error states, calm encouraging copy | Flows, wireframes, microcopy | A first-time grader completes the handoff without help in 90 s |
| `fitness-product-designer` | Gathers benchmark evidence, shapes the workout information architecture and the original visual direction, and critiques screens at phone, tablet and desktop widths. | `docs/design-benchmark.md`, screen hierarchy and focal visuals | Each screen is anchored in the workout, original, and clean at 320–1280 px in both themes |
| `fitness-ux-writer` | Writes Coach Rowan's voice and every interface word, including consent at the moment of sharing and honest demo, offline, empty, error and success states. | Interface copy, consent wording, state messages | Every message is true to what the app does and makes no promise it can't keep |
| `coaching-finance-analyst` | Advises on running cost and return (storage, egress, video minutes, hosting, payments, rewards, AI, coaching time) using a fictional pilot; never moves money or holds credentials. | Cost and return reviews, free-tier comparisons, break-even price lift | Every number is labelled actual, estimate or unknown, with a dated source; money decisions are left to Rowan |
| `dream-agent` (**Dream**) | Finds an opportunity to make coaching easier for the client and Rowan. | Owns `coaching-experiments`, builds local changes when requested and tests a client task. | The change is reversible, the evidence is clear and Dalia and Wren can review it. |
| `business-risk-reviewer` (**Arden**) | Reviews pricing, cancellation and refund evidence, injury risk, credentials and claims, media consent, privacy, accessibility, insurance and complaint escalation. | Uses `coaching-risk-review` for read-only issue spotting and dispute prevention. | Each finding identifies the client impact, missing evidence and responsible reviewer. No legal signoff, agreement changes or outbound messages. |
| `qa-engineer` | Test strategy and execution: unit, integration, Playwright e2e, axe accessibility, device test checklist, demo reset verification | Test suites, test reports | The suite is green on CI and the device checklist is updated honestly |
| `netlify-engineer` | Creates and configures **this repo's own** Netlify project: build settings (tests run before build), env-var scopes, functions, scheduled functions, production deploys from `main` with **Deploy Previews turned off**, rollback | `netlify.toml`, deploy runbook | `main` deploys production automatically, no Deploy Previews are created, and the other assignments' projects are untouched |
| `supabase-auth-engineer` (**Odile**, added Step 11) | Supabase Auth sign-in (email sign-up with confirmation, login, logout, password recovery, Continue with Google). `profiles` and roles, self-promotion guards, coach assignments. RLS and private-storage ownership policies. The user-token check for every Agents/chat/Approve request. The owner-only promotion script. **No service-role, secret or admin key.** | `supabase/migrations/`, `supabase/manual/`, `supabase/tests/`, `docs/login-plan.md`, `docs/private-storage-plan.md`, `docs/supabase-setup-checklist.md` | Negative and positive RLS tests pass (local mock now, real Supabase once Rowan creates the project). Vera has signed off. No privileged key anywhere. |

## Shared skills map

● = primary owner · ○ = must apply it in their own work

| Skill | orch | builder | arch | product | OFF | pwa | media | pay | remind | sec | console | Sable | Wren | qa | netlify | auth |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Privacy and fictional-data hygiene | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ● | ○ | ○ | ○ | ○ | ○ | ○ |
| Honest status labelling | ● | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |  |  | ○ | ○ | ○ |
| Idempotency and safe retries |  |  | ● |  | ○ | ○ | ○ | ○ | ○ |  | ○ |  |  | ○ |  |  |
| Offline-first / IndexedDB |  |  | ○ |  | ○ | ● | ○ |  |  |  |  |  | ○ | ○ |  |  |
| Time zones and local time |  |  | ○ | ○ |  |  | ○ | ○ | ● |  |  |  | ○ | ○ |  |  |
| Supabase RLS and storage |  |  | ○ |  |  |  | ○ | ○ | ○ | ● | ○ |  |  | ○ |  | ○ |
| Netlify Functions and limits |  |  | ○ |  | ○ |  | ○ | ○ | ○ | ○ | ○ |  |  |  | ● | ○ |
| Secrets management |  | ○ |  |  |  |  |  | ○ | ○ | ● | ○ |  |  |  | ○ | ○ |
| Accessibility (WCAG 2.2 AA) |  |  |  | ○ |  | ○ | ○ |  |  |  | ○ | ○ | ● | ○ |  |  |
| Mobile-first and HIG patterns |  |  |  | ○ |  | ○ | ○ |  |  |  |  | ○ | ● | ○ |  |  |
| Visual design tokens |  |  |  |  |  | ○ |  |  |  |  | ○ | ● | ○ |  |  |  |
| Testing (Vitest/Playwright/axe) | ○ |  | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |  |  | ● | ○ | ○ |
| Encouraging, non-medical copy |  |  |  | ● | ○ |  |  |  | ○ |  |  | ○ | ○ |  |  |  |
| Claude API / GitHub API |  | ○ |  |  |  |  |  |  |  | ○ | ● |  |  |  | ○ |  |
| Third-party attribution and licences |  |  | ○ | ○ | ● |  | ○ |  |  |  |  |  |  |  |  |  |
| Supabase Auth with the user's token (no privileged key) |  |  | ○ |  |  |  |  |  |  | ○ | ○ |  |  |  | ○ | ● |

## Hand-offs

product → Wren/Sable (flows, visuals) → architect (schema, routes) → Odile (auth, RLS, storage ownership) → specialists build in parallel behind interfaces → security review → qa → netlify deploy → orchestrator reports.
