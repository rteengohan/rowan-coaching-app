// Worked example: coach-only unused-month estimate (fictional months). Rowan decides any refund.
// Run: node knowledge/payments-engineer/examples/unused-month-estimate.mjs
export function estimate({ price, scheduled, delivered, noShows = 0, rescheduledPending = 0, disputed = false }) {
  const flags = [];
  if (rescheduledPending) flags.push(`${rescheduledPending} rescheduled call(s) not yet held`);
  if (noShows) flags.push(`${noShows} client no-show(s): rule not decided (open question Q7)`);
  if (disputed) flags.push("client disputes a call");
  const undelivered = Math.max(0, scheduled - delivered - noShows);
  const amount = Math.round(price * undelivered / scheduled * 100) / 100;
  return { amount, basis: `${price} × ${undelivered}/${scheduled}`, review: flags.length ? "AMBIGUOUS — needs Rowan's review" : "clear", flags };
}
const cases = [
  ["4-call month, 3 delivered", { price: 225, scheduled: 4, delivered: 3 }],
  ["5-call month, 3 delivered", { price: 225, scheduled: 5, delivered: 3 }],
  ["4-call month, 2 delivered, 1 no-show", { price: 225, scheduled: 4, delivered: 2, noShows: 1 }],
  ["group 4-call month, 4 delivered", { price: 100, scheduled: 4, delivered: 4 }],
];
for (const [label, c] of cases) console.log(label.padEnd(40), JSON.stringify(estimate(c)));
