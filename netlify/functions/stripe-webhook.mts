/*
 * POST /api/stripe-webhook. Owner: Hollis. TEST MODE only. Verifies Stripe-Signature (HMAC-SHA256,
 * 300 s tolerance, constant-time compare) over the raw body, then dedupes by event id.
 *
 * NOT DURABLE: the seen-event set and outcome log are in memory, so they reset on a cold start and
 * are not shared between function instances. A durable unique `event_id` table needs a database
 * write path that is not decided yet (Decision for Rowan). The server has no privileged Supabase
 * key (D23), so it cannot write payments itself.
 */
import { handleWebhook, type PaymentOutcome } from "./_shared/payments-core.mts";

export const config = { path: "/api/stripe-webhook", method: "POST" };

const seen = new Set<string>();
const outcomes: PaymentOutcome[] = []; // in-memory only; ids and months, no personal data beyond client uuid

export default async (req: Request): Promise<Response> =>
  handleWebhook(req, {
    env: process.env,
    now: () => Date.now(),
    seen,
    onOutcome: (o) => {
      outcomes.push(o);
    },
  });
