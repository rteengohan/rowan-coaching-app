# Change pipeline references

All retrieved **2026-12-10**.

**Claude** (https://platform.claude.com/docs/en/models/overview, https://platform.claude.com/docs/en/api/messages/create, https://platform.claude.com/docs/en/api/migration-2026-10-21)
- `POST https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version: 2026-10-21`. Model `claude-opus-5-5` ($4/$20 per MTok, 1M context, 128K output, default effort `medium`).
- On `2026-10-21`, `temperature`/`top_p`/`top_k` return a 400. Forced `tool_choice` (any/tool) returns a 400 on Opus 5.5, so use structured outputs (`output_config.format`).
- Handle `stop_reason: "refusal"` (`stop_details.category`) and `max_tokens`. Use the SDK `@anthropic-ai/sdk`.

**GitHub** (https://docs.github.com/rest/repos/contents)
- `PUT /repos/{owner}/{repo}/contents/{path}` with `{message, content(base64), branch, sha}`. `sha` is required when updating.
- Multi-file changes: Git Data API (blobs → tree → commit → update ref), then `POST /pulls`, then `PUT /pulls/{n}/merge`.

**Netlify** (https://docs.netlify.com/deploy/deploy-types/deploy-previews/, https://docs.netlify.com/build/functions/overview/)
- A PR gets `deploy-preview-<n>--<site>.netlify.app`. A function can subscribe to `deploySucceeded`. Background functions run up to 15 min.
