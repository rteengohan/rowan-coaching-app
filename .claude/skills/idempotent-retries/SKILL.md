---
name: idempotent-retries
description: "Use when designing anything that can be retried: uploads, sends, payments, webhooks, reminders or agent commits. It gives idempotency keys and dedupe rules so retries never duplicate."
---

# Idempotent retries

- **Client-generated UUID** per capture item, created at capture time. It is the DB primary key and part of the storage path, so retries upsert instead of insert.
- **Uploads:** the deterministic path `media/{client_id}/{item_uuid}/{file}`. "Already exists" on retry counts as success.
- **Stripe:** an `Idempotency-Key` on Checkout Session creation, derived from `(client_id, plan, billing_month)`. Store webhook `event.id` under a unique constraint and ignore repeats.
- **Reminders:** unique `(recipient, kind, subject_id, due_slot)`, plus the provider's idempotency key.
- **Agent commits:** approval is bound to a hash of the diff. Re-approve if the hash changes.
- **Retry policy:** exponential backoff with jitter on network errors, 429 and 5xx. Never retry other 4xx errors; fix the request instead. Cap the attempts.
- Every retryable operation needs a test that runs it **twice** and asserts exactly one effect.
