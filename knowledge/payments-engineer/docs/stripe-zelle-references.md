# Stripe and Zelle references

All retrieved **2026-12-10**.

| Fact | Source |
|---|---|
| Checkout `mode`: `payment` (one-time) or `subscription` | https://docs.stripe.com/payments/checkout/how-checkout-works |
| Fulfil on `checkout.session.completed`. A session can be `complete` while payment is still processing, so check `payment_status`. | https://docs.stripe.com/checkout/fulfillment · https://docs.stripe.com/api/checkout/sessions |
| Hosted Checkout waits up to 10 s for the webhook response before redirecting | https://docs.stripe.com/checkout/fulfillment |
| Verify `Stripe-Signature` with the `whsec_` secret over the raw payload | https://docs.stripe.com/webhooks |
| Test cards: 4242 4242 4242 4242 succeeds. 4000 0000 0000 9995 is declined (insufficient funds). | https://docs.stripe.com/testing · https://docs.stripe.com/terminal/references/testing |
| Test clocks for subscription lifecycles | https://docs.stripe.com/billing/testing |

**Signature scheme used in our example** (from Stripe's webhook docs on manual verification): the header is `t=<unix>,v1=<hex>`, where `v1 = HMAC-SHA256(secret, "<t>.<raw body>")`, with a timestamp tolerance (Stripe's libraries default to 300 s). Prefer the official `stripe` library's `constructEvent` in real code.

**Zelle:** no API here. The client reports, Rowan verifies. Going live, refunds and plan prices are **Rowan's decisions**.
