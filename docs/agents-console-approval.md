# Protected Agents page: propose → approve → ship

*Checked 2026-12-10 · Builds on [claude-messages-api.md](claude-messages-api.md), [github-contents-api.md](github-contents-api.md) and [netlify-functions.md](netlify-functions.md)*

## Goal

Rowan types a change request ("make the Ask Rowan button bigger"). An agent proposes a concrete code change, Rowan reviews it, and **nothing reaches the live app without Rowan's explicit approval**.

## Flow

```
1. /agents (coach-only; the server checks the coach role on every call; the demo switch can't open it)
2. Rowan submits a request ─▶ POST /api/agents/proposals  → row {status: "drafting"}
3. Background Function (≤15 min): reads public repo files from GitHub, calls Claude,
   validates the JSON against a schema, checks the path allowlist, stores the diff → status "awaiting_approval"
4. The UI shows: summary, risk, per-file diff, tests to run, rollback note
5. Rowan taps **Approve for preview** (re-confirms) ─▶ function creates branch agent/<id>,
   one atomic commit, opens a PR → Netlify Deploy Preview URL shown → status "preview_ready"
6. Rowan checks the preview on a phone, then **Ship to live** or **Reject**
   Ship → merge the PR into main → Netlify production deploy → deploySucceeded event → status "live"
   Reject → close the PR, delete the branch → status "rejected"
```

## Safety rules

- **Two human gates:** preview, then live. Approvals are bound to a **hash of the proposed diff**, so if the diff changes, approval is needed again.
- **Base check:** if `main` moved since the proposal, mark it stale and regenerate rather than merge blind.
- **Path allowlist:** allow `src/`, `public/`, `docs/` and tests. **Deny** secrets and `.env*`, and send auth, payment and RLS policy files and `netlify.toml` to a "needs a human developer" review.
- **Data boundary:** the agent context is the repo and public docs only. No client records, messages, payments, media, private brief or credentials.
- **Limits:** a per-day proposal cap and a max token budget per proposal. Every step goes to an audit log table (who, when, diff hash, PR number, deploy ID).
- **Rollback:** Netlify instant rollback to the previous deploy, plus a revert PR.
- The class demo shows this page only as a **read-only sample** with a fictional proposal. Real proposals need Rowan's signed-in coach account.
