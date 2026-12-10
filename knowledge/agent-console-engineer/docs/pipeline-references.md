# Change pipeline references: class flow

All retrieved **2026-12-10**.

**Claude** (https://platform.claude.com/docs/en/models/overview, https://platform.claude.com/docs/en/api/messages/create, https://platform.claude.com/docs/en/api/migration-2026-10-21)
- `POST https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version: 2026-10-21`. Model `claude-opus-5-5` ($4/$20 per MTok, 1M context, 128K output, default effort `medium`).
- On `2026-10-21`, `temperature`/`top_p`/`top_k` return a 400. Forced `tool_choice` (any/tool) returns a 400 on Opus 5.5, so use structured outputs (`output_config.format`).
- Handle `stop_reason: "refusal"` (`stop_details.category`) and `max_tokens`. Use the SDK `@anthropic-ai/sdk`.

**GitHub** (https://docs.github.com/en/rest/git/refs, https://docs.github.com/rest/repos/contents)
- `GET /repos/{o}/{r}/git/ref/heads/main` gives the current head, compared with the proposal's `baseSha`.
- **Update a reference:** `PATCH /repos/{o}/{r}/git/refs/heads/main` with `{sha, force}`. The docs say `force` "indicates whether to force the update or to make sure the update is a fast-forward update. Leaving this out or setting it to `false` will make sure you're not overwriting work" (default `false`). The statuses are 200, 409 and 422.
- A fine-grained token needs **Contents: write** for creating and updating refs (plus Workflows only for workflow files, which we refuse).
- Single file: `PUT /repos/{o}/{r}/contents/{path}` with the current blob `sha` (required when updating).

**Netlify** (https://docs.netlify.com/deploy/deploy-types/deploy-previews/, https://docs.netlify.com/build/functions/overview/, https://docs.netlify.com/build/functions/configuration/)
- Deploy Previews are on by default for PRs (and for Agent Runner runs). **For the class deployment they are turned off** at *Project configuration › Developer settings › Continuous deployment › Branches and deploy contexts › Configure*. That isn't done yet; it's set when the project is created.
- A commit to `main` (the production branch) gives a production deploy. A function can subscribe to `deploySucceeded`. Background functions run up to 15 min, synchronous functions 60 s.
