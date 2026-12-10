# Success criteria: live class demo, then private pilot

*Last updated: 2026-12-10*

## A. Successful live class demo

The grader opens the public Netlify URL on a phone or laptop. **No sign-in, payment, camera or personal data is needed.**

**The 90-second script (must pass on the deployed site):**
1. Client view → Today shows the workout, the next check-in, the next call in local time, and **Ask Rowan**.
2. Ask Rowan → pick a bundled sample form clip → optional note → **Save for our call** (under 10 s).
3. Switch to the coach view → inbox grouped by client → play the clip → **Flag for call** and add a short note.
4. Open the next call → the item is on the agenda automatically → mark it discussed, write a recap and one action.
5. Switch to the client view → the item shows *discussed/resolved*, and the action appears in next week's list.
6. **Reset demo** restores the seed week.

**Also visible in the demo, with honest labels:**
- Open Food Facts: a real barcode typed or picked from a list returns a real product. Confirm the serving, adjust the portion, see daily totals with "unknown" handled, and see the OFF attribution. **Live.**
- Stripe Checkout with a test card and a "TEST MODE" banner. Paid status comes from the webhook. **Sandbox.**
- Zelle report → coach verify. Plans at USD 225 / 100. A coach-only unused-month estimate with an ambiguous case flagged. **Demo data.**
- Notification center with reminders that stop after completion. Email shown as a preview or test inbox. **Sandbox.**
- Video join: a simulated call plus the Zoom fallback link. **Needs account** for the live embed.
- Agents page in the public demo: a read-only fictional proposal. The **graded live Agents run** is separate: Rowan signs in as the single super admin, reviews the diff, approves once, the server rechecks, the change commits to `main` and Netlify deploys production (no Deploy Preview). See `docs/agents-console-approval.md` for the 9 acceptance criteria. **Needs owner sign-in and accounts.**
- The app installs (manifest and service worker valid). Today and capture drafts work offline.
- axe shows no serious or critical violations on the main screens, and all touch targets are ≥ 44 px.
- No real people, client content or secrets anywhere in the repo, the site, screenshots or logs.

## B. Successful later private pilot (only after the owner decides)

**Entry gates (owner-approved):** Supabase Auth live with the coach role restricted to Rowan. RLS and storage policy tests green, including group isolation. A privacy notice and data-deletion path exist. Real iPhone and Android device tests passed (install, capture, upload resume, video, push or email). Backups confirmed.

**Pilot shape:** 3–5 invited clients for 4 weeks. Stripe stays in test mode until Rowan separately chooses live mode. Email reminders go only to clients who opted in.

**Success measures:**
- ≥ 90% of shared items are answered or discussed by the next call, and none are lost.
- Median capture time is under 10 s, and clients use Ask Rowan at least weekly.
- **Zero** cross-client or cross-group data exposures, duplicated uploads, double charges or reminders sent after completion.
- Payment status always matches Stripe or the coach's verification. Overdue cases are flagged correctly.
- Rowan reports less time preparing calls, and clients rate the experience as encouraging.
- Every Agents-console change shipped had exactly one explicit super-admin approval, passed every server recheck, and has an audit entry.
