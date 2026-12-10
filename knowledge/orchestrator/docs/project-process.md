# Project process (Rowan Coaching)

Retrieved **2026-12-10** from this repo: `CLAUDE.md`, `docs/decisions.md`, `docs/expert-roster.md`

- **Stage gates:** Dr. Lee's 16-step guide arrives in stages from Rowan. Do only the current step, then stop and report.
- **Priority:** the weekly handoff (capture → coach review → agenda → follow-up) in a 90-second demo comes first.
- **Hand-off contract:** Changed / Verified / Status label / Risks / Decisions for Rowan / Next owner and reviewer.
- **Rowan decides:** anything with cost (paid plans, vendors, model upgrades), privacy (data retention, what's stored) or client-service consequences (refunds, reminder defaults, going live).
- **Peer-review pairs:** see `CLAUDE.md` → "Peer review pairs".
- **Agents console class flow** (updated 2026-12-10, per Rowan's check of the published guide):
  - The single super admin approves the diff once, and the server rechecks authorization, paths, file version and rate limits.
  - The change is committed directly to `main`, and Netlify deploys production. Deploy Previews are off.
  - Don't plan PR, preview or second-approval tasks for it. Spec: `docs/agents-console-approval.md`.
- **Documentation-only steps** don't touch provider settings, accounts, money or live changes.
- **Step 11 rules (2026-12-10):**
  - Supabase uses only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` + the user's token, with no privileged key (D23).
  - Unshared drafts are private even from the coach (D25).
  - The Agents console may change only exact allowlisted public content files (D26).
  - Auth changes are reviewed by Vera, and by Ines when the schema changes.
