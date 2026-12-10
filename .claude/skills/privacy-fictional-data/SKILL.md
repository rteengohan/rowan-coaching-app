---
name: privacy-fictional-data
description: "Use whenever handling data, examples, screenshots, logs, prompts or commits: keeps the private brief, real client data and secrets out of the public repo and out of agent context."
---

# Privacy and fictional data

The repository `rteengohan/rowan-coaching-app` is **public**.

**Never** commit, log, screenshot or put into a prompt:
- the owner's original product brief or interview notes
- real client names, messages, media, weigh-ins, food logs or payments
- credentials, API keys, tokens, webhook secrets
- the owner's personal email or phone

**Always:**
- Use fictional records with obviously fictional names (for example "Demo client Juniper Vale") and reserved domains (`example.com`, `example.org`).
- Use reserved phone ranges only when a phone number is unavoidable (US 555-01xx).
- Software agents work from public technical material only. Client records stay in Supabase behind RLS and never enter agent context.
- Run the secret/PII scan (`knowledge/security-engineer/examples/secret-scan.mjs`) before any commit.
