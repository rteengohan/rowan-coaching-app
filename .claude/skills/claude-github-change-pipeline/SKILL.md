---
name: claude-github-change-pipeline
description: "Use for the Agents console: Claude proposal generation, the single super-admin approval, server-side rechecks, a fast-forward commit to main, and the Netlify production deploy (the required class flow)."
---

# Agents console: required class flow (updated 2026-12-10)

**The class flow is the only flow.**
1. Rowan signs in as the single super admin and sees the proposed diff.
2. Rowan **approves once**.
3. A server function rechecks the approval.
4. It commits **directly to `main`**.
5. Netlify runs a **production** deploy.

There are **no pull requests, no Deploy Previews and no second approval.** Netlify Deploy Previews are turned off for the class deployment. Full spec and the 9 acceptance criteria: `docs/agents-console-approval.md`.

- **Claude:** `POST https://api.anthropic.com/v1/messages` with `anthropic-version: 2026-10-21` and model `claude-opus-5-5`.
  - Use structured outputs (`output_config.format`).
  - No `temperature`/`top_p`/`top_k`. No forced `tool_choice` on Opus 5.5.
  - Check `stop_reason` (`refusal`, `max_tokens`) before using the output. Run it in a background function (15 min limit).
- **Server rechecks on approve, in order (stop at the first failure, commit nothing):**
  1. Authorization: a valid session and the super-admin claim
  2. The diff hash equals the approved hash
  3. Allowed paths
  4. The expected file version: `main` head equals `baseSha`, and each file's blob sha is unchanged
  5. Rate limits
  6. An idempotency key, so a double approval makes exactly one commit
- **GitHub:**
  - Blobs → tree → commit (`parents:[baseSha]`), then `PATCH /git/refs/heads/main` with `{sha, force:false}`. Fast-forward only: 409/422 means stale, so regenerate. Never force.
  - For a single file, `PUT /contents/{path}` with the current blob `sha`.
  - The token is fine-grained for this repo only, with **Contents: write**.
- **Netlify:** a push to `main` gives a production deploy. The build runs tests first, so a failing test means a failed deploy and the old version stays live. `deploySucceeded` marks the change live. Use instant rollback when needed.
- **Path rules:**
  - Allow: `src/`, `public/`, `docs/`, tests.
  - Deny: `.env*`, secrets and keys, `private/`, brief files.
  - Human developer only: auth, payments, RLS policies and migrations, `netlify.toml`, `.github/`.
- **Data boundary:** repo files and public docs only. Never client data or secrets.
- **Not in this documentation step:** no provider settings changed, no accounts, no live change.
