# Just Keep Rowan Fitness — Product Specification (class-safe)

*Last updated: 2026-12-10 · Status: research and roster stage, no application code yet*

This is the public, class-safe specification for the ISM 6427C end-of-term project. It paraphrases the owner's private brief. The raw brief, interview notes, earlier trainer files, real client content and credentials are **not** in this repository and must never be added.

## One-line promise

Clients capture a question or form clip in seconds between sets. The coach answers during the week. Every unresolved item rolls into the next call, with payment, training and follow-up in one place.

## Audiences and modes

| Mode | Who | Access | Data |
|---|---|---|---|
| **Public class demo** | Grader or classmate | No sign-in, no payment, no camera, no personal data. A switch flips between a fictional client view and a fictional coach view. A **Reset demo** button restores the seed data. | Fictional only, stored on the device |
| **Signed-in client** | An invited client | Own persistent account (Supabase Auth) | Only their own records |
| **Coach admin** | Rowan only | Real coach administration | All of the coach's clients |
| **Agents console** | Rowan only, as the single super admin | Developer page: shows the proposed diff, and Rowan approves once. The server rechecks, commits to `main`, and Netlify deploys production. | Public technical material only, no client data |

The demo switch is a UI toggle. It never grants a real role. Real roles are checked on the server and enforced by database row-level security.

## Core workflow: the weekly handoff (build first)

1. **Today** shows the client the workout, the next check-in, the next call in their local time, and one obvious **Ask Rowan** button.
2. **Capture** saves text, a photo, a short form video, a voice note or attached media. A question is optional. The client can save a draft, preview it, retake or remove it, and retry an interrupted upload without losing or duplicating the item. The client then picks **Send now** or **Save for our call**.
3. **Coach inbox** groups new items by client. The coach can review footage, give feedback, answer early, ask a follow-up or flag an item for discussion.
4. **Call agenda**: unresolved shared items roll into the next call agenda automatically. Private drafts stay private until shared.
5. **Call**: the coach records attendance, a short recap and agreed actions. Unfinished actions carry into the next week.
6. **Follow-up**: the client and coach both see what is answered, resolved or still open.

This must be demonstrable end to end in **90 seconds** (see [success-criteria.md](success-criteria.md)).

## Feature areas (built in stages)

- **Scheduling and calls**: private and group meetings, rescheduling, time-zone conflict warnings, client confirm or request-change, a single join point. Embedded video is preferred. A coach-configured Zoom link is the fallback.
- **Training**: assigned workouts (exercises, sets, reps, optional load or effort), client logs, form clips and progress. Easy resume after a missed day.
- **Accountability**: optional weigh-ins with units, small challenges, habit streaks, wins, obstacles, time constraints and next actions.
- **Food logging**: Open Food Facts barcode lookup, confirm the product and serving, adjust the portion, add manual or family and cultural meals, and see daily totals. Unknown values show as **unknown**, never as 0. The scope is general fitness and habit support, not medical or dietetic advice.
- **Plans and payments**: monthly plans paid in advance. Demo defaults are **USD 225/month (individual)** and **USD 100/month (group)**, editable in one config place. Zelle payments are client-reported and coach-verified. Cards go through hosted Stripe Checkout in **test mode**. Recurring billing only by explicit choice. States tracked: due, paid, unsuccessful, canceled, overdue. A redirect alone never proves payment.
- **Unused-month estimate (coach only)**: an estimate of the unused part of a prepaid month, based on scheduled versus delivered calls (four- and five-call months). Ambiguous cases are flagged for review. The coach decides any refund.
- **Reminders and notifications**: check-in prompts, meeting reminders, next actions, and upcoming or late payments. Reminders respect local time, quiet hours, channel preferences and duplicate prevention, and stop once the action is done. Includes a working in-app notification center and opt-in email in a test inbox first. A coach view shows who needs a personal follow-up.
- **Group privacy**: each group member's questions, activity, weigh-ins, media and billing stay separate from other members.

## Honesty labels

The UI and docs state for each capability whether it is **Live**, **Sandbox/Test**, **Needs account**, **Needs device test** or **Needs owner approval**.

## Out of scope until the owner decides

Taking real payments, inviting real clients, enabling outbound messages to real addresses, and any medical, diagnostic or dietetic claims.
