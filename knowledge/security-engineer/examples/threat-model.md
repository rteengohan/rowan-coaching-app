# Worked example: threat model excerpt (not executable)

| Asset | Threat | Control | Test |
|---|---|---|---|
| Client form videos | Another client guesses a path | Private bucket, RLS by `client_id`, short signed URLs | Negative storage test |
| Coach role | Demo switch or a forged claim grants coach | Role only in server-set `app_metadata`. Demo is client-side only. | `client_cannot_read_coach_notes` |
| Payments | Fake "paid" via the redirect URL | Paid only from a signature-verified webhook | `webhook-signature.mjs`, `webhook-dedupe.mjs` |
| Agents console | Prompt injection makes the agent edit auth or secrets | Path allowlist, diff-hash approval, two human gates, no secrets in context | `agent-console-engineer/examples/approval-guard.mjs` |
| Public repo | The private brief or keys get committed | `.gitignore`, secret scan, review | `secret-scan.mjs` |
