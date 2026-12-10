---
name: claude-github-change-pipeline
description: "Use for the Agents console: Claude Messages API proposal generation, GitHub branch/commit/PR/merge, Netlify preview and deploy, two-gate approval."
---

# Claude → GitHub → Netlify change pipeline (retrieved 2026-12-10)

- **Claude:** `POST https://api.anthropic.com/v1/messages` with `anthropic-version: 2026-10-21` and model `claude-opus-5-5`.
  - Use structured outputs (`output_config.format`).
  - No `temperature`/`top_p`/`top_k`, because they return a 400 on this version. No forced `tool_choice` on Opus 5.5.
  - Check `stop_reason` for `refusal` and `max_tokens`. Run it in a background function.
- **GitHub:** a single file uses `PUT /repos/{o}/{r}/contents/{path}` (`sha` is required when updating). Multi-file changes use Git Data (blobs → tree → commit → ref), then `POST /pulls`. The merge uses `PUT /pulls/{n}/merge`.
- **Netlify:** the PR gets a Deploy Preview, the merge to `main` deploys production, and `deploySucceeded` marks the change live.
- **Gates:** (1) approve for preview, (2) ship to live. Both are bound to the diff hash, and both need Rowan's coach session.
- **Data boundary:** repo files and public docs only. Never client data or secrets.
