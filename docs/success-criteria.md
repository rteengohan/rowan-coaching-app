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

## A2. Step 11 login and access acceptance tests

*Local-mock tests exist now (`bash supabase/tests/run-local-mock.sh`, LOCAL MOCK, not real Supabase). The same checks must pass on the real project once Rowan creates it (**Needs account**).*

1. **Default role.** Given a new email or Google sign-up, then a `profiles` row exists with `role = client` and `is_super_admin = false`, whatever the sign-up metadata says.
2. **No self-promotion.** Given a signed-in user, when they try to change their own `role` or `is_super_admin` (directly, after setting the owner flag, or by inserting a profile), then it's refused.
3. **Unshared drafts stay private.** Given client A's draft item and its media, then nobody but A can read them: not the assigned coach, an unrelated coach, group member B, the super-admin flag alone, or an anonymous visitor.
4. **Shared to the assigned coach only.** Given A shares the item, then A's assigned coach can read the item and its media, and B, an unrelated coach and the super-admin flag alone still can't. Un-sharing or unassigning removes the coach's access.
5. **Storage ownership.** Uploads go only to `{own uid}/{item uuid}/…`. No user can write into or delete from another user's folder.
6. **Promotion script.** The script refuses placeholders, an unverified identity, an id/email mismatch, and a second super admin, and promotes exactly one verified user. Its verification part is read-only.
7. **Agents requests.** Every Agents/chat/Approve request without a valid user token gets 401. With a valid token but without `is_super_admin`, it gets 403. A configured secret or service-role key makes the function refuse to start.
8. **No privileged key anywhere.** `node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs` passes.
9. **Console scope.** Only exact allowlisted public content files can be approved. Broad paths (`src/`, `docs/`, `tests/`, `public/`, migrations, workflows, `netlify.toml`, `.env`) are refused (`approval-guard.mjs`, 40/40).
10. **Not yet tested** (Needs account or device): real Supabase Auth and Storage, Google OAuth, confirmation and recovery emails, installed-app sign-in on iPhone and Android.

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
