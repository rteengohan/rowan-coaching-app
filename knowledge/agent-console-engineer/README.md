# Arlo (agent-console-engineer): knowledge folder

**Required class flow (updated 2026-12-10):** the single super admin sees the diff and approves once. The server rechecks authorization, allowed paths, the expected file version and rate limits, commits directly to `main`, and Netlify deploys production. No PR, no Deploy Preview, no second approval. The full spec is `docs/agents-console-approval.md`.

1. `docs/pipeline-references.md`: Claude Messages API, GitHub Git refs/commits/contents APIs and Netlify production deploys, with sources
2. `examples/approval-guard.mjs` (runnable: the full server-side recheck with every blocked case)
3. `examples/proposal-schema.mjs` (runnable)
4. `examples/github-sequence.md` (not run: needs a token and Rowan's live approval)
