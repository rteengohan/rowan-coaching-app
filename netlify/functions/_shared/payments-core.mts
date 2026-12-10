/*
 * Payments server logic with dependency injection. Owner: Hollis. TEST MODE ONLY.
 *
 * Disabled unless PAID_ACTIONS_ENABLED === 'true' AND STRIPE_SECRET_KEY starts with sk_test_.
 * An sk_live_ key is ALWAYS refused (500, no outbound call). The webhook is the only thing
 * that proves a card payment; a redirect proves nothing. Logs nothing sensitive.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { json, unauthorized, type VerifyUser } from "./contracts.ts";
import { getPlan } from "../../../src/payments/plans.ts";

export interface PaymentsEnv {
  PAID_ACTIONS_ENABLED?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  URL?: string;
}

export type Gate = { ok: true } | { ok: false; response: Response };

export function gate(env: PaymentsEnv): Gate {
  const key = env.STRIPE_SECRET_KEY ?? "";
  if (key.startsWith("sk_live_")) {
    return { ok: false, response: json({ error: "Live keys are refused", code: "live_key_refused" }, 500) };
  }
  if (env.PAID_ACTIONS_ENABLED !== "true" || !key.startsWith("sk_test_")) {
    return { ok: false, response: json({ label: "Sandbox/Test", reason: "not_configured" }, 503) };
  }
  return { ok: true };
}

/* ---------- Checkout ---------- */

export interface CheckoutDeps {
  env: PaymentsEnv;
  fetch: typeof fetch;
  verifyUser: VerifyUser;
}

export async function handleCheckout(req: Request, deps: CheckoutDeps): Promise<Response> {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const user = await deps.verifyUser(req);
  if (!user) return unauthorized();
  const g = gate(deps.env);
  if (!g.ok) return g.response;

  let body: { planId?: unknown; periodMonth?: unknown; recurring?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const plan = typeof body.planId === "string" ? getPlan(body.planId) : null;
  const month = typeof body.periodMonth === "string" ? body.periodMonth : "";
  if (!plan || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: "Invalid plan or month" }, 400);
  const recurring = body.recurring === true; // explicit opt-in only

  const origin = deps.env.URL ?? new URL(req.url).origin;
  const form = new URLSearchParams({
    mode: recurring ? "subscription" : "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(plan.monthlyCents),
    "line_items[0][price_data][product_data][name]": `${plan.name} (${month})`,
    "metadata[client_id]": user.userId,
    "metadata[plan]": plan.id,
    "metadata[period_month]": month,
    success_url: `${origin}/demo/payments?checkout=return`,
    cancel_url: `${origin}/demo/payments?checkout=canceled`,
  });
  if (recurring) form.set("line_items[0][price_data][recurring][interval]", "month");

  const res = await deps.fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${deps.env.STRIPE_SECRET_KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "idempotency-key": `checkout:${user.userId}:${plan.id}:${month}:${recurring ? "sub" : "pay"}`,
    },
    body: form.toString(),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!res || !res.ok) return json({ error: "Checkout is unavailable", code: "stripe_error" }, 502);
  const session = (await res.json().catch(() => null)) as { url?: unknown } | null;
  if (typeof session?.url !== "string") return json({ error: "Checkout is unavailable", code: "stripe_error" }, 502);
  return json({ label: "Sandbox/Test", url: session.url });
}

/* ---------- Webhook ---------- */

export const TOLERANCE_SECONDS = 300;

export function verifySignature(header: string, raw: string, secret: string, nowSec: number): boolean {
  let t = 0;
  const sigs: string[] = [];
  for (const part of header.split(",")) {
    const [k, v] = part.split("=");
    if (k === "t") t = Number(v);
    else if (k === "v1" && v) sigs.push(v);
  }
  if (!Number.isFinite(t) || t <= 0 || Math.abs(nowSec - t) > TOLERANCE_SECONDS) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  let ok = false;
  for (const s of sigs) {
    const got = Buffer.from(s);
    if (got.length === expected.length && timingSafeEqual(got, expected)) ok = true;
  }
  return ok;
}

export interface PaymentOutcome {
  eventId: string;
  kind: "paid" | "failed";
  clientId: string;
  planId: string;
  periodMonth: string;
}

export interface WebhookDeps {
  env: PaymentsEnv;
  now: () => number; // ms
  /** Event ids already processed. In-memory by default: NOT durable (see Decision for Rowan). */
  seen: Set<string>;
  /** Called at most once per event id. */
  onOutcome: (o: PaymentOutcome) => void | Promise<void>;
}

export async function handleWebhook(req: Request, deps: WebhookDeps): Promise<Response> {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const g = gate(deps.env);
  if (!g.ok) return g.response;
  const secret = deps.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!secret) return json({ label: "Sandbox/Test", reason: "not_configured" }, 503);

  const raw = await req.text(); // raw body, exactly as signed
  const header = req.headers.get("stripe-signature") ?? "";
  if (!verifySignature(header, raw, secret, Math.floor(deps.now() / 1000))) {
    return json({ error: "Invalid signature" }, 400);
  }

  let event: { id?: unknown; type?: unknown; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (typeof event.id !== "string" || typeof event.type !== "string") return json({ error: "Invalid event" }, 400);
  if (deps.seen.has(event.id)) return json({ received: true, duplicate: true });

  const obj = event.data?.object ?? {};
  let kind: PaymentOutcome["kind"] | null = null;
  if (event.type === "checkout.session.completed") kind = obj["payment_status"] === "paid" ? "paid" : null;
  else if (event.type === "checkout.session.async_payment_succeeded") kind = "paid";
  else if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") kind = "failed";

  const meta = (obj["metadata"] ?? {}) as Record<string, unknown>;
  if (kind && typeof meta["client_id"] === "string" && typeof meta["plan"] === "string" && typeof meta["period_month"] === "string") {
    await deps.onOutcome({
      eventId: event.id,
      kind,
      clientId: meta["client_id"],
      planId: meta["plan"],
      periodMonth: meta["period_month"],
    });
  }
  deps.seen.add(event.id);
  return json({ received: true });
}
