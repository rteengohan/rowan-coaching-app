# Agents console: owner-only Claude drafting (Steps 13–15)

Status: **Needs owner approval**. Tested with fakes only. The first real draft is Rowan's, in Step 15.

## How a draft runs
1. Rowan (the verified super admin) presses **Ask <agent> to draft**. Nothing is called when the page loads.
2. The server checks identity, the instruction (at most 600 characters, no email addresses or phone numbers), the hourly limits and the estimated daily spend.
3. It resolves the agent's model from its family setting (below). If none is configured, it stops: no charge, and no draft attempt used.
4. It reserves one of **2 draft attempts per day (all users together)** in the durable Supabase store before calling. A failed attempt (error, refusal, invalid file) still counts. Nothing is retried automatically.
5. It makes one request to the Netlify AI Gateway: `POST <gateway>/v1/messages`, with up to 1,500 output tokens, no extended thinking, and one `write_file` tool offered with `tool_choice: auto` (never forced). The reply is validated against `content/checkin-questions.schema.json`, and the result becomes a normal proposal: diff, reject, or one explicit approval.

Approval, rejection and manual proposals are never blocked by the draft limit or the spend estimate.

## Trust rules for the AI endpoint
- The endpoint origin comes only from the platform-injected `NETLIFY_AI_GATEWAY_URL` (or `NETLIFY_AI_GATEWAY_BASE_URL`). `ANTHROPIC_BASE_URL`, if present, must have the same origin. Ordinary `*.netlify.app` sites are not trusted.
- The credential is only `NETLIFY_AI_GATEWAY_KEY`. A personal `ANTHROPIC_API_KEY` is never read, and the public Anthropic API is never called.
- HTTPS only, redirects refused, no credentials, ports or queries in the URL. Anything else fails closed ("Needs account").

## Settings (Netlify, production; names only)
| Name | Who | Notes |
|---|---|---|
| `NETLIFY_AI_GATEWAY_URL`, `NETLIFY_AI_GATEWAY_KEY`, `ANTHROPIC_BASE_URL` | injected by Netlify | not set by hand |
| `ANTHROPIC_MODEL_OPUS`, `ANTHROPIC_MODEL_SONNET`, `ANTHROPIC_MODEL_HAIKU` | Rowan (non-secret) | the class default model of each family; it must be a Netlify-supported Claude id of that same family, or drafting for that family stays off. The values are recorded in Rowan's private step notes, not in this public repo. |
| `GITHUB_TOKEN` | Rowan | fine-grained, Contents read/write on this repository only |
| `AGENT_DAILY_SPEND_CAP_USD` | optional | estimate cap, default 1.00 |

`PAID_ACTIONS_ENABLED`, payments and client messaging stay off and are unrelated to drafting.

## Deploy verification
After approval the console reads `https://rowan-coaching-app.netlify.app/version.json` (cache bypassed, fixed origin, redirects refused). It shows **Live** only when the stamp holds the exact approved 40-character commit with `context: production`. An older stamp is **pending**, and an unreadable stamp is **unverified**.
