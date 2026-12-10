---
name: secrets-handling
description: "Use whenever a credential, key, token or webhook secret is involved: where it lives, who enters it, and how to keep it out of code, logs and prompts."
---

# Secrets handling

- **Rowan enters every secret** in the provider's settings (Netlify env vars with Functions scope, marked secret). Agents never ask for a secret in chat and never write one to disk.
- Code reads secrets from `process.env` inside functions only. Browser code gets only public values: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and the Stripe publishable test key.
- **Supabase: no privileged key exists in this project.** No service-role, secret (`sb_secret_…`) or admin key in Netlify, the runtime, the browser, tests or examples. Functions act as the user by forwarding the user's own access token. If a design seems to need one, stop and redesign it (a `private` security-definer function, or owner-only manual SQL) with Vera and Ines.
- `.gitignore` covers `.env*`. Provide an `.env.example` with names only.
- Logs redact `Authorization`, `x-api-key`, `Stripe-Signature` and email bodies.
- The GitHub token for the Agents console is fine-grained, limited to this repo, with **Contents: write** only. The class flow needs no pull-request or Workflows permission.
- A suspected leak means: stop, tell Rowan which secret to rotate, and never try to "clean up" history yourself.
