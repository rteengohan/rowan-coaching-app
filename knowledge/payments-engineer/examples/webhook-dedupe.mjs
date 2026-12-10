// Worked example: process each Stripe event at most once (Stripe retries deliveries).
// Run: node knowledge/payments-engineer/examples/webhook-dedupe.mjs
const processed = new Set(); const ledger = [];      // stand-ins for a unique-constrained table and the payments ledger
function handle(evt) {
  if (processed.has(evt.id)) return "duplicate ignored";
  processed.add(evt.id);
  const s = evt.data.object;
  if (evt.type === "checkout.session.completed" && s.payment_status === "paid") { ledger.push({ month: s.metadata.month, state: "paid" }); return "marked paid"; }
  if (evt.type === "checkout.session.completed") return "complete but not paid yet: wait for async event";
  if (evt.type === "checkout.session.async_payment_failed") { ledger.push({ month: s.metadata.month, state: "unsuccessful" }); return "marked unsuccessful"; }
  if (evt.type === "checkout.session.expired") return "session expired: month stays due";
  return "ignored type";
}
const paid = { id: "evt_demo_1", type: "checkout.session.completed", data: { object: { payment_status: "paid", metadata: { month: "2026-12" } } } };
for (const e of [paid, paid, { id: "evt_demo_2", type: "checkout.session.expired", data: { object: { metadata: { month: "2027-01" } } } }])
  console.log(e.id, "→", handle(e));
console.log("ledger:", JSON.stringify(ledger), "(expected exactly one paid entry)");
