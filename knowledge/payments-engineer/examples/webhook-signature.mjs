// Worked example: verify a Stripe-style webhook signature (fictional secret and event; no network).
// Run: node knowledge/payments-engineer/examples/webhook-signature.mjs
import crypto from "node:crypto";
const secret = "whsec_FICTIONAL_TEST_ONLY_not_a_real_secret";
const raw = JSON.stringify({ id: "evt_demo_001", type: "checkout.session.completed", data: { object: { id: "cs_test_demo", payment_status: "paid", metadata: { client: "demo-juniper", month: "2026-12" } } } });
const sign = (t, body) => crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
export function verify(header, body, now = Math.floor(Date.now() / 1000), tolerance = 300) {
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=")));
  const t = Number(parts.t); if (!t || Math.abs(now - t) > tolerance) return "reject: timestamp outside tolerance";
  const expected = Buffer.from(sign(t, body)), got = Buffer.from(parts.v1 ?? "");
  return expected.length === got.length && crypto.timingSafeEqual(expected, got) ? "ok" : "reject: bad signature";
}
const t = Math.floor(Date.now() / 1000);
console.log("valid header:     ", verify(`t=${t},v1=${sign(t, raw)}`, raw));
console.log("tampered body:    ", verify(`t=${t},v1=${sign(t, raw)}`, raw.replace("paid", "unpaid")));
console.log("replayed (1h old):", verify(`t=${t - 3600},v1=${sign(t - 3600, raw)}`, raw));
