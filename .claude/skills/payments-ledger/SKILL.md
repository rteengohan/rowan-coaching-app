---
name: payments-ledger
description: "Use for plans, Stripe test Checkout, webhooks, Zelle report/verify, payment states and the coach-only unused-month estimate."
---

# Payments ledger rules

- **Plans** live in one config: individual USD 225/month, group USD 100/month, both prepaid. Recurring billing only on explicit opt-in (`mode: subscription`). The default is `mode: payment`.
- **Paid only via a verified webhook:** check the `Stripe-Signature` with `whsec_…` over the raw body. Use `checkout.session.completed` with `payment_status = "paid"`, the async succeeded/failed events, and `expired`. A redirect proves nothing.
- **Idempotency:** a key on session creation, and `event.id` stored unique.
- **States:** due, reported (Zelle), paid, unsuccessful, canceled, overdue.
- **Zelle:** the client reports, the coach verifies or rejects. Only verified counts as paid.
- **Unused-month estimate:** coach-only, flagged when ambiguous. **Rowan decides every refund.**
- **Test mode only:** `sk_test_` keys and a visible TEST MODE banner. Going live is Rowan's decision.
