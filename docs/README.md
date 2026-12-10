# Just Keep Rowan Fitness docs index

*Research stage completed 2026-12-10. Every topic note lists its official sources and the date they were checked. Re-check anything older than about 30 days before relying on it.*

## Start here
- [product-spec.md](product-spec.md): class-safe product specification
- [coaching-workflow.md](coaching-workflow.md): weekly handoff lifecycle and acceptance criteria
- [success-criteria.md](success-criteria.md): what counts as a successful class demo and private pilot
- [expert-roster.md](expert-roster.md): AI agent team, jobs and shared-skills map
- [agent-brains.md](agent-brains.md): each agent's first name, model and rationale, voice, working style and knowledge folder
- [decisions.md](decisions.md): design decisions (ADR log)
- [open-questions.md](open-questions.md): outstanding questions for the owner
- [step-10-interviews.md](step-10-interviews.md): preserved Step 10 agent interview replies, with Step 11 supersession notes
- [login-plan.md](login-plan.md): Step 11 sign-in, roles, access and the Agents-console check
- [private-storage-plan.md](private-storage-plan.md): private media bucket, ownership and signed-URL rules
- [supabase-setup-checklist.md](supabase-setup-checklist.md): owner-only Supabase, Google and Netlify setup actions

## Research notes by topic
| Topic | Note |
|---|---|
| Open Food Facts fields, serving math, attribution | [open-food-facts.md](open-food-facts.md) |
| iPhone and Android install, offline behavior | [pwa-install-offline.md](pwa-install-offline.md) |
| Photo, video and voice capture, uploads | [media-capture.md](media-capture.md) |
| Netlify Functions, time limits, secrets, deploys | [netlify-functions.md](netlify-functions.md) |
| Supabase Auth, RLS, private storage | [supabase-auth-storage.md](supabase-auth-storage.md) |
| Claude Messages API | [claude-messages-api.md](claude-messages-api.md) |
| GitHub Contents API | [github-contents-api.md](github-contents-api.md) |
| Protected Agents page approval flow | [agents-console-approval.md](agents-console-approval.md) |
| Test-mode hosted payments (Stripe) and Zelle | [payments-stripe.md](payments-stripe.md) |
| In-app video calls | [video-calls.md](video-calls.md) |
| Scheduled reminders and notifications | [reminders-notifications.md](reminders-notifications.md) |
| Testing and accessibility | [testing-accessibility.md](testing-accessibility.md) |

## Status
| Area | Status |
|---|---|
| Research and roster (Steps 1–6) | ✅ Done |
| Subagents, skills, knowledge folders (Steps 7–9) | ✅ Done. Now `.claude/agents/` (16), `.claude/skills/` (21), `knowledge/` (16) after Step 11 |
| Agent interviews (Step 10) | ✅ Preserved in `step-10-interviews.md` |
| Login planning and setup files (Step 11) | ✅ Plan, migrations, manual promotion SQL, checklist. Tested on a **local mock** only. Waiting for Rowan's review. |
| Application code | ⏳ Not started |
| Netlify project for this repo | ⏳ Not created yet |
| Supabase project, Google OAuth | ⏳ Owner actions in `supabase-setup-checklist.md` (Needs account) |
| Real accounts and live payments | 🔒 Owner decision |
