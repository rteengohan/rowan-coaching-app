import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { PaymentRecord } from "../../src/domain/types.ts";
import {
  IllegalTransitionError,
  applyCardEvent,
  estimateUnusedMonth,
  isSettled,
  rejectZelle,
  reportZelle,
  verifyZelle,
} from "../../src/payments/ledger.ts";
import { PLANS, formatUsd } from "../../src/payments/plans.ts";
import { handleCheckout, handleWebhook, type PaymentOutcome } from "../../netlify/functions/_shared/payments-core.mts";

const NOW = "2026-12-10T12:00:00.000Z";
const rec = (method: "card" | "zelle", status: PaymentRecord["status"] = "pending"): PaymentRecord => ({
  id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f9001",
  clientId: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a01",
  planId: "individual",
  periodMonth: "2026-12",
  amountCents: PLANS.individual.monthlyCents,
  currency: "USD",
  method,
  status,
  createdAt: NOW,
  updatedAt: NOW,
});

describe("plans", () => {
  it("D19 prices", () => {
    expect(PLANS.individual.monthlyCents).toBe(22500);
    expect(PLANS.group.monthlyCents).toBe(10000);
    expect(formatUsd(22500)).toBe("$225.00");
  });
});

describe("ledger", () => {
  it("zelle: pending -> reported -> verified", () => {
    const r = reportZelle(rec("zelle"), { reference: "Sample memo", paidOn: "2026-12-09", now: NOW });
    expect(r.status).toBe("reported");
    expect(isSettled(r)).toBe(false);
    const v = verifyZelle(r, { now: NOW });
    expect(v.status).toBe("verified");
    expect(isSettled(v)).toBe(true);
  });
  it("zelle: not received returns to pending with a note", () => {
    const r = rejectZelle(reportZelle(rec("zelle"), { now: NOW }), { note: "nothing in account", now: NOW });
    expect(r.status).toBe("pending");
    expect(r.reference).toContain("nothing in account");
    expect(r.reportedAt).toBeUndefined();
  });
  it("illegal transitions throw", () => {
    expect(() => verifyZelle(rec("zelle"), { now: NOW })).toThrow(IllegalTransitionError);
    expect(() => reportZelle(rec("zelle", "verified"), { now: NOW })).toThrow(IllegalTransitionError);
    expect(() => reportZelle(rec("card"), { now: NOW })).toThrow(IllegalTransitionError);
    expect(() => applyCardEvent(rec("zelle"), { eventId: "e1", kind: "paid", now: NOW }, new Set())).toThrow(IllegalTransitionError);
    expect(() => applyCardEvent(rec("card", "paid"), { eventId: "e2", kind: "failed", now: NOW }, new Set())).toThrow(IllegalTransitionError);
  });
  it("card: paid via event; duplicate event id is a no-op", () => {
    const first = applyCardEvent(rec("card"), { eventId: "evt_1", kind: "paid", now: NOW }, new Set());
    expect(first.applied).toBe(true);
    expect(first.record.status).toBe("paid");
    const again = applyCardEvent(first.record, { eventId: "evt_1", kind: "paid", now: NOW }, first.seen);
    expect(again.applied).toBe(false);
    expect(again.record).toBe(first.record);
  });
  it("card: failed", () => {
    expect(applyCardEvent(rec("card"), { eventId: "evt_f", kind: "failed", now: NOW }, new Set()).record.status).toBe("failed");
  });
  it("estimate: clear and ambiguous", () => {
    expect(estimateUnusedMonth({ monthlyCents: 22500, scheduled: 4, delivered: 3 })).toMatchObject({ cents: 5625, review: "clear" });
    const a = estimateUnusedMonth({ monthlyCents: 22500, scheduled: 4, delivered: 2, clientNoShows: 1 });
    expect(a.review).toBe("ambiguous");
    expect(a.flags.length).toBe(1);
    expect(estimateUnusedMonth({ monthlyCents: 22500, scheduled: 0, delivered: 0 }).cents).toBeNull();
  });
});

const USER = { userId: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a01", isSuperAdmin: false };
const okUser = async () => USER;
const noUser = async () => null;
const post = (body: unknown) =>
  new Request("http://localhost/api/checkout", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const ENABLED = { PAID_ACTIONS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_FAKE" };
const BODY = { planId: "individual", periodMonth: "2026-12" };

describe("checkout", () => {
  it("no user -> 401, nothing fetched", async () => {
    const f = vi.fn();
    const res = await handleCheckout(post(BODY), { env: ENABLED, fetch: f, verifyUser: noUser });
    expect(res.status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });
  it("unconfigured -> 503 Sandbox/Test", async () => {
    const f = vi.fn();
    for (const env of [{}, { STRIPE_SECRET_KEY: "sk_test_FAKE" }, { PAID_ACTIONS_ENABLED: "true" }]) {
      const res = await handleCheckout(post(BODY), { env, fetch: f, verifyUser: okUser });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ label: "Sandbox/Test", reason: "not_configured" });
    }
    expect(f).not.toHaveBeenCalled();
  });
  it("sk_live is refused and fetch is never called", async () => {
    const f = vi.fn();
    const res = await handleCheckout(post(BODY), {
      env: { PAID_ACTIONS_ENABLED: "true", STRIPE_SECRET_KEY: "sk_live_FAKE" },
      fetch: f,
      verifyUser: okUser,
    });
    expect(res.status).toBe(500);
    expect(f).not.toHaveBeenCalled();
  });
  it("test key -> one fetch with an Idempotency-Key and the server-side price", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ url: "https://checkout.stripe.test/s/fake" }), { status: 200 }));
    const res = await handleCheckout(post({ ...BODY, amountCents: 1 }), { env: ENABLED, fetch: f as unknown as typeof fetch, verifyUser: okUser });
    expect(res.status).toBe(200);
    expect((await res.json()).url).toContain("checkout.stripe.test");
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.stripe.com/v1/checkout/sessions");
    const h = init.headers as Record<string, string>;
    expect(h["idempotency-key"]).toBe(`checkout:${USER.userId}:individual:2026-12:pay`);
    expect(String(init.body)).toContain("unit_amount%5D=22500");
    expect(String(init.body)).toContain("mode=payment");
  });
  it("rejects a bad plan", async () => {
    const f = vi.fn();
    const res = await handleCheckout(post({ planId: "free", periodMonth: "2026-12" }), { env: ENABLED, fetch: f, verifyUser: okUser });
    expect(res.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
});

const SECRET = "whsec_FAKE_TEST_ONLY";
const WENV = { ...ENABLED, STRIPE_WEBHOOK_SECRET: SECRET };
const NOW_MS = Date.parse(NOW);
const event = (id: string, type = "checkout.session.completed", status = "paid") =>
  JSON.stringify({
    id,
    type,
    data: { object: { payment_status: status, metadata: { client_id: USER.userId, plan: "individual", period_month: "2026-12" } } },
  });
const sign = (t: number, body: string) => `t=${t},v1=${createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex")}`;
const hook = (body: string, header: string) =>
  new Request("http://localhost/api/stripe-webhook", { method: "POST", body, headers: { "stripe-signature": header } });
const mk = () => {
  const outcomes: PaymentOutcome[] = [];
  return { outcomes, deps: { env: WENV, now: () => NOW_MS, seen: new Set<string>(), onOutcome: (o: PaymentOutcome) => void outcomes.push(o) } };
};

describe("webhook", () => {
  const t = Math.floor(NOW_MS / 1000);
  it("unconfigured -> 503; sk_live -> 500", async () => {
    const m = mk();
    expect((await handleWebhook(hook("{}", ""), { ...m.deps, env: {} })).status).toBe(503);
    expect((await handleWebhook(hook("{}", ""), { ...m.deps, env: { ...WENV, STRIPE_SECRET_KEY: "sk_live_FAKE" } })).status).toBe(500);
  });
  it("bad signature -> 400", async () => {
    const m = mk();
    const body = event("evt_a");
    expect((await handleWebhook(hook(body, sign(t, body).replace(/.$/, "0")), m.deps)).status).toBe(400);
    expect((await handleWebhook(hook(body + " ", sign(t, body)), m.deps)).status).toBe(400);
    expect((await handleWebhook(hook(body, ""), m.deps)).status).toBe(400);
    expect(m.outcomes).toHaveLength(0);
  });
  it("old timestamp -> 400", async () => {
    const m = mk();
    const body = event("evt_b");
    expect((await handleWebhook(hook(body, sign(t - 301, body)), m.deps)).status).toBe(400);
    expect(m.outcomes).toHaveLength(0);
  });
  it("valid -> paid once; replay is a no-op", async () => {
    const m = mk();
    const body = event("evt_c");
    expect((await handleWebhook(hook(body, sign(t, body)), m.deps)).status).toBe(200);
    const replay = await handleWebhook(hook(body, sign(t, body)), m.deps);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ duplicate: true });
    expect(m.outcomes).toEqual([{ eventId: "evt_c", kind: "paid", clientId: USER.userId, planId: "individual", periodMonth: "2026-12" }]);
  });
  it("completed but unpaid is not marked paid", async () => {
    const m = mk();
    const body = event("evt_d", "checkout.session.completed", "unpaid");
    expect((await handleWebhook(hook(body, sign(t, body)), m.deps)).status).toBe(200);
    expect(m.outcomes).toHaveLength(0);
  });
  it("async failed -> failed outcome", async () => {
    const m = mk();
    const body = event("evt_e", "checkout.session.async_payment_failed", "unpaid");
    await handleWebhook(hook(body, sign(t, body)), m.deps);
    expect(m.outcomes[0]?.kind).toBe("failed");
  });
});
