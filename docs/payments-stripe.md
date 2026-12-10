# Payments: hosted Stripe Checkout (test mode) and Zelle

*Checked 2026-12-10 · Sources: [How Checkout works](https://docs.stripe.com/payments/checkout/how-checkout-works), [Fulfill orders](https://docs.stripe.com/checkout/fulfillment), [Webhooks](https://docs.stripe.com/webhooks), [Checkout Session API](https://docs.stripe.com/api/checkout/sessions), [Testing](https://docs.stripe.com/testing), [Billing testing](https://docs.stripe.com/billing/testing)*

## Card payments

- Use **hosted Checkout**: our function creates a Checkout Session, and the client pays on Stripe's page.
- Default: `mode: "payment"` (one month paid in advance). `mode: "subscription"` is offered **only when the client explicitly opts into recurring billing**.
- **The webhook is the proof of payment, not the redirect.** Handle `checkout.session.completed` and mark the month paid only when `payment_status === "paid"`. A session can be `complete` while payment is still processing. Also handle `checkout.session.async_payment_succeeded` / `async_payment_failed` and `checkout.session.expired`.
- **Verify `Stripe-Signature`** with the `whsec_…` secret over the **raw** request body.
- Hosted Checkout waits **up to 10 s** for our webhook response before redirecting, so respond fast and do slow work later.

## Safe retries

- Send an `Idempotency-Key` on session creation, derived from `(client_id, plan, billing_month)`, so a double tap doesn't create two sessions for the same month.
- Process each webhook event **at most once**: store `event.id` under a unique constraint and ignore repeats. Stripe retries deliveries.
- Before creating a new session, check whether that month is already paid or has an open session.

## Test mode

- Use only `sk_test_…` keys. The UI shows a "TEST MODE — no real money" banner.
- `4242 4242 4242 4242` succeeds. `4000 0000 0000 9995` is declined (insufficient funds). Use any future expiry and any CVC.
- Test clocks can simulate subscription renewals and failures.

## Zelle (manual)

Zelle has no API here. The client **reports** a payment (amount, date, optional reference). The status becomes `reported`, and the coach **verifies** or **rejects** it. Only `verified` counts as paid, and verification stops payment reminders.

## Payment states

`due → paid` (verified card or Zelle), `unsuccessful`, `canceled`, `overdue` (past the due date and not paid), `reported` (Zelle, pending). We keep the history, receipts (Stripe receipt URL, or the coach's note for Zelle) and methods.

## Unused-month estimate (coach only)

`estimate = monthly_price × (scheduled_calls − delivered_calls − client_no_shows) / scheduled_calls`

A month can have four or five scheduled calls. Rescheduled, partial or disputed calls are flagged as **ambiguous, needs review**. This is an estimate only: Rowan decides any refund and actions it in Stripe or Zelle manually.

## Plans config

One file holds the editable defaults: individual **USD 225/month**, group **USD 100/month**.
