# Outstanding questions

*Last updated: 2026-12-10 (Step 11). The owner (Rowan) answers unless noted. Settled items from Rowan's brief are in `decisions.md` (D23–D28), not here.*

| # | Question | Blocks | Default if unanswered |
|---|---|---|---|
| Q1 | Dr. Lee's guide link isn't readable from this environment. Rowan is supplying the steps in stages (Steps 7–11 received). | Step ordering | Follow Rowan's staged instructions |
| Q2 | Name for the new Netlify project (for example `rowan-coaching-app`), and is it OK for an agent to create it at the deploy step? | First deploy | Ask at the deploy step |
| Q3 | Public identifier for the Open Food Facts `User-Agent`: the **public repo URL** as the contact (no inbox), or a project alias you create? Should we fill in OFF's API usage form? Never a private inbox. | OFF proxy | Repo URL only |
| Q4 | Which video provider account will you create (Daily, Jitsi-hosted, Zoom Video SDK)? Free-tier limits and recording terms still need checking. | Live embedded video | Simulated call plus Zoom link fallback |
| Q5 | Email provider and sending domain for opt-in reminders (Resend proposed) | Email beyond the test inbox | Test inbox or preview only |
| Q6 | Default quiet hours, and default reminder lead times (for example 24 h and 1 h before calls) | Reminder defaults | 21:00–07:00. 24 h and 1 h. |
| Q7 | How should a client no-show count in the unused-month estimate (as delivered, or flagged)? | Estimate rule | Flag as ambiguous |
| Q8 | Media retention: how long are form clips and voice notes kept, and can clients delete their own? | Storage policy, privacy notice | Client can delete. Coach-set retention. |
| Q9 | Group call size limit, and should group members see each other's names in calls? | Video and group design | Names visible only inside the live call |
| Q10 | Which account becomes the super admin (and coach)? You choose it privately and promote it yourself with `supabase/manual/promote-super-admin.sql`. It never goes in the repo or chat. | Live Agents run | — |
| Q11 | The session's working branch `claude/relaxed-volta-mo8p9o` has no commits beyond `main` (checked 2026-12-10), so no PR was needed. Keep it or delete it? | Repo tidiness | Leave it |
| Q12 | *Settled in Step 11:* email/password with confirmation, recovery, and Continue with Google. A 6-digit email code stays an optional later addition for installed iPhone apps. | — | — |
| Q13 | Agent models: Hollis (payments) runs on Sonnet, with a mandatory Opus security review by Vera. Upgrade Hollis to Opus (higher API cost per task)? | Payments build quality and cost | Sonnet plus Vera's review |
| Q14 | Basil (Open Food Facts) runs on Haiku, the cheapest and fastest model. Keep it, or move to Sonnet if the food work grows beyond barcode lookup? | Cost and quality | Haiku |
| Q15 | Should the class demo's Agents page show Maren and the team's names and personalities to graders, or keep them developer-only? | Presentation | Developer-only, plus screenshots for Step 10 |
| Q16 | Open Food Facts v3.6 marks some nutrient values as **estimates** (`~`, from ingredients). Show them labelled "≈ estimate" but leave them out of daily totals, or count them? | Food totals, client trust | Show them labelled, don't count them |
| Q17 | **Anthropic spend limit and rate caps** (proposals per day, approvals per hour; the example uses 3 per hour) for the Agents console. No project doc sets them yet. | Live Agents run | Spending stays off until you set them |
| Q18 | Shared-phone policy: should "Sign out and clear this phone" delete local unsent drafts, and how long do sessions last on a shared device? | Capture UX, privacy | Ask before deleting unsent drafts |
| Q19 | Food energy when kcal is missing: show "unknown" only, or also show a labelled kJ÷4.184 estimate? And when the manufacturer value and `value_computed` differ, which is shown? | Food totals, client trust | "Unknown" only, manufacturer value only |
| Q20 | After the class demo, does open email/Google sign-up stay on, or is sign-up limited to people you invite? | Pilot access | Fictional and class test accounts only during the class |
| Q21 | Signed-URL expiry for clip playback (proposed 120 s) and whether the bucket gets file-size and type limits before video provider choice (Q4) | Media step | 120 s, limits set at the capture step |
| Q22 | Should the **super-admin (Agents console) account and the coach account be the same account**? Same: simpler, but the console sign-in can also read assigned clients' shared items. Separate: stronger isolation, but two sign-ins. Also, may the super admin see every client's display name (needed to assign coaches)? | Promotion PART 3, coach assignment | Ask before running PART 3 |
| Q23 | If a client **un-shares** an item after you've reviewed it or it's on the agenda: (a) it disappears from your view and the agenda, (b) it stays as a "withdrawn" placeholder with no content, or (c) it locks once reviewed? And when a client moves to a new coach, does the new coach see earlier shared items? | Coach review, agenda | (a). In the current schema, a newly assigned coach sees all of the client's shared items, including earlier ones. |

## Added in Step 12 (2026-12-10), decisions for Rowan
- **Q24 Agents-console store.** Implemented as Supabase tables under the super admin's own token (migration `20261210000400`), failing closed until the project exists. Confirm, or choose Netlify Blobs instead. The migration needs to be applied by Rowan when Supabase is provisioned.
- **Q25 Agent drafting cost.** `PAID_ACTIONS_ENABLED` is unset (off). Confirm the daily cap (`AGENT_DAILY_SPEND_CAP_USD`, default USD 1.00), the limits (5 approvals and 20 proposals per hour), and whether drafting should move to a background function with pre-reserved spend (Vera N5).
- **Q26 Approval spec vs code.** `docs/agents-console-approval.md` describes a Git Data API head check and a `{id, text}` schema; the code uses the Contents API blob-sha check (never forces) and the real `content/checkin-questions.schema.json`. Update the doc, or require the head check (Vera N6).
- **Q27 Card payments.** How to record verified webhook outcomes durably without a privileged key; Zelle payee details to show; whether recurring billing is offered.
- **Q28 Food lookup at class scale.** Per-IP rate limit on public `/api/food` (Vera N9) and the OFF contact (repo URL in the User-Agent today).
- **Q29 Supabase settings at provisioning.** Redirect allow-list `/auth/callback` and `/auth/reset`; enable "Secure password change" (Vera N2).
- **Q30 Durable reminders and notifications.** Email provider and domain (Q5), default quiet hours (Q6); the scheduled function previews only.
