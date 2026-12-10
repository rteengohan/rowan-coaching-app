# Claude Messages API (for the Agents console)

*Checked 2026-12-10 · Sources: [Models overview](https://platform.claude.com/docs/en/models/overview), [Opus 5.5](https://platform.claude.com/docs/en/models/opus-5-5/overview), [Pricing](https://platform.claude.com/docs/en/about-claude/pricing), [Create a Message](https://platform.claude.com/docs/en/api/messages/create), [Tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview), [API version 2026-10-21 migration](https://platform.claude.com/docs/en/api/migration-2026-10-21)*

## Request basics

- `POST https://api.anthropic.com/v1/messages`
- Headers: `x-api-key` (from the Netlify secret `ANTHROPIC_API_KEY`), `anthropic-version: 2026-10-21`, `content-type: application/json`.
- Use the official TypeScript SDK `@anthropic-ai/sdk` inside Netlify Functions. Call it **server-side only**, and never put the key in the browser.

## Model choice

| Model | ID | Price in/out per MTok | Notes |
|---|---|---|---|
| Claude Opus 5.5 | `claude-opus-5-5` | $4 / $20 | Default. 1M context, 128K output. Adaptive thinking is always on. **Default effort `medium`.** |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | $2 / $10 | Use only if the owner chooses it |
| Claude Haiku 5.5 | `claude-haiku-5-5` | from $0.10 / $0.50 | Use only if the owner chooses it |

## Things that bite on current models

- **Thinking can't be disabled on Opus 5.5.** Control depth with `output_config: { effort: "low" | "medium" | "high" | ... }`.
- **`temperature` / `top_p` / `top_k` return a 400** on API version `2026-10-21`, so don't send them.
- **Forced tool choice (`any` / `tool`) returns a 400 on Opus 5.5.** For a structured "proposed change", use **structured outputs** (`output_config.format` with a JSON schema) or `tool_choice: auto` plus `strict: true` tools.
- Check `stop_reason` before reading the content. Handle `refusal` (with `stop_details.category`) and `max_tokens`.
- No assistant prefill.
- Long generations: stream, or run inside a **Background Function**, because a synchronous Netlify function has a 60 s limit.

## Planned use

The proposal function sends Claude the change request, selected **public repository files** and the docs in `docs/`. It asks for a JSON object `{summary, risk, files:[{path, action, content}], tests, rollback}`, validated against a schema before it is stored.

**Never send client records, messages, payments, media, the private brief or secrets.** The function builds its context from the Git tree only.
