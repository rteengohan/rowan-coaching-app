/*
 * POST /api/checkout. Owner: Hollis. Creates a hosted Stripe Checkout Session (TEST MODE only).
 * Logic and gating live in _shared/payments-core.mts. Requires a signed-in user (401 otherwise).
 */
import { verifyUser } from "./_shared/auth.mts";
import { handleCheckout } from "./_shared/payments-core.mts";

export const config = { path: "/api/checkout", method: "POST" };

export default async (req: Request): Promise<Response> =>
  handleCheckout(req, { env: process.env, fetch: globalThis.fetch, verifyUser });
