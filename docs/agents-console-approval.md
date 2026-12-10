# Protected Agents page: required class flow

*Updated 2026-12-10 to match the course's published guide (as verified by Rowan). This is the **only** approval flow for the graded deployment. Earlier drafts described a preview/PR stage and a second approval. Those are **not** part of the class flow.*

## The class flow in one paragraph

Rowan signs in as the **single super admin**, describes a change, and sees the agent's **proposed diff**. Rowan **explicitly approves it once**. A server-side function then **rechecks authorization, allowed paths, the expected file version and rate limits**. If every check passes, it commits the approved change **directly to `main`** in this repo, and Netlify runs a **production deploy** from `main`. **Netlify Deploy Previews are turned off** for the class deployment.

## Flow

```
1. Rowan signs in (Supabase Auth). Only the single super-admin account can open /agents.
   The demo switch never grants access. Every function call re-verifies the role server-side.
2. Rowan types a request ─▶ POST /api/agents/proposals → status "drafting"
3. Background Function (≤ 15 min):
   - reads public repo files at main's current commit (recorded as baseSha) plus each target file's blob sha
   - calls Claude, gets a structured proposal, validates the schema, the exact-path allowlist and the file's content schema
   - stores the diff, its hash, baseSha and the expected blob shas → status "awaiting_approval"
4. The Agents page shows: summary, risk, a per-file diff, tests that will run, rollback note
5. Rowan taps **Approve and deploy** (one explicit confirmation dialog) → POST /api/agents/proposals/:id/approve
6. The approval function rechecks, in order, and stops at the first failure (status "blocked: <reason>"):
   a. authorization: the user's own access token is validated with Supabase Auth (/auth/v1/user,
      publishable key + Bearer token), the caller's own profiles row read under RLS has is_super_admin = true,
      and the approval comes from the same admin (docs/login-plan.md §5; no privileged Supabase key)
   b. integrity: diff hash equals the hash shown when Rowan approved
   c. allowed paths: every path is an exact allowlist entry (class scope: content/checkin-questions.json,
      update only), and its content passes that file's schema
   d. expected file version: main's head is still baseSha, and each file's current blob sha is still the expected one
   e. rate limits: approvals per hour and proposals per day are under the caps
   f. not already applied: an idempotency key per proposal, so a double tap commits once
7. One atomic commit straight to main (Git Data API: blobs → tree → commit →
   PATCH refs/heads/main with force:false, which fast-forwards only and fails if main moved)
   → status "committed"
8. Netlify production deploy from main. Its build runs the test suite first, and a failing test fails the deploy,
   so the previous production deploy stays live. deploySucceeded → status "live". deployFailed → status "deploy_failed".
```

## Security checks and tests (kept)

- **Server-side, every time:** authorization, path allowlist, expected version, rate limit, idempotency, schema validation. The browser is never trusted for any of these.
- **Path rules (exact-path allowlist, updated 2026-12-10 after Rowan's review):** the console may change **only** the files named in the server's allowlist, matched exactly (no folder prefixes, no wildcards, case-sensitive). Every listed file is **public content** with its own schema, checked when the proposal is stored and again at approval. Class scope is one file: `content/checkin-questions.json` (`{version: 1, questions: [{id, text}]}`, ids `q` plus 1–3 digits, text 1–200 characters, at most 12 questions, no extra keys). The only allowed action is **update**. Create, delete and rename are refused.
- **Refused before any match:** `..`, `.` or empty path segments, a leading `/`, backslashes and control characters (so `content/../src/x.ts` is blocked), and lookalikes such as `content/checkin-questions.json.bak` or a different letter case. One refused path blocks the whole proposal.
- **Outside the console (human developer only):** all application code (`src/`), tests, `docs/`, `public/`, auth, billing and payments, `supabase/` (migrations and RLS policies), `.github/`, `netlify.toml`. **Denied outright:** `.env*`, secrets and keys, `private/`, any brief file. Adding a file to the allowlist is a human code change, reviewed by Ines and Vera.
- **Build gate:** the production build command runs the tests before building (`npm test && npm run build`). This is planned, and Nell will confirm it when the project exists.
- **Data boundary:** the agent sees the allowlisted public content file(s) and public docs only. No client records, messages, payments, media, the private brief or credentials.
- **Audit log:** who, when, request, diff hash, baseSha, commit sha, deploy ID, final status.
- **Rollback:** Netlify instant rollback to the previous production deploy, plus a revert commit proposed through the same flow.
- **Credentials:** a fine-grained GitHub token for this repo only, with **Contents: write** (no pull-request permission needed). Rowan enters it as a Netlify secret.
- The public class demo (no sign-in) shows only a read-only **fictional** sample proposal. The graded live run uses Rowan's real sign-in.

## Acceptance criteria (Given / When / Then)

1. **Only the super admin.** Given a visitor, a demo-mode user or a signed-in client, when they open `/agents` or call any agents endpoint, then they get "not authorized", and nothing is proposed or committed.
2. **Diff before approval.** Given a proposal, when Rowan opens it, then the full per-file diff, risk, tests and rollback note are visible *before* the Approve button is enabled.
3. **One explicit approval.** Rowan approves once, in one confirmation dialog. There is no preview step and no second approval.
4. **Server rechecks.** Given approval, when any recheck fails (role, diff hash, path, file version, rate limit), then nothing is committed, and the status names the failed check.
5. **Stale version.** Given `main` or a target file changed after the proposal was made, then the approval is blocked as "stale: regenerate". It is never force-pushed.
6. **Exactly one commit.** Given Rowan double-taps Approve, or the network retries, then exactly one commit reaches `main`.
7. **Production deploy.** Given the commit lands on `main`, then Netlify runs a production deploy, and the page shows the deploy state and URL. **No Deploy Preview is created.**
8. **Failing tests block the release.** Given a commit whose tests fail, then the production deploy fails, the previous version stays live, and the status is `deploy_failed`.
9. **Audit and rollback.** Every attempt is in the audit log, and Rowan can roll back to the previous production deploy.

## Not done in this documentation step

No provider settings were changed, no accounts or tokens created, nothing deployed, and no live change performed. Turning off Deploy Previews in Netlify happens when the project is created (see `docs/netlify-functions.md`).
