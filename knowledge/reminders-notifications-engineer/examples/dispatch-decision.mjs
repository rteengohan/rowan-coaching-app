// Worked example: the reminder decision function (local time, quiet hours, stop-on-complete, dedupe). Fictional data.
// Run: node knowledge/reminders-notifications-engineer/examples/dispatch-decision.mjs
const localHour = (d, tz) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(d));
const sent = new Set();
export function decide(r, now, user) {
  const key = `${r.recipient}|${r.kind}|${r.subjectId}|${r.dueSlot}`;
  if (sent.has(key)) return "skip: duplicate";
  if (r.isComplete()) return "cancel: action already complete";
  const h = localHour(now, user.tz), [qs, qe] = user.quiet;           // e.g. [21, 7]
  if (qs > qe ? (h >= qs || h < qe) : (h >= qs && h < qe)) return `defer: quiet hours (${h}:00 local in ${user.tz})`;
  const channels = ["in-app", ...(user.emailOptIn ? ["email(test inbox)"] : [])];
  sent.add(key); return `send via ${channels.join(" + ")}`;
}
const juniper = { tz: "America/Chicago", quiet: [21, 7], emailOptIn: true };
const oskar = { tz: "Europe/Lisbon", quiet: [21, 7], emailOptIn: false };
const now = new Date("2026-12-16T23:00:00Z");   // 17:00 Chicago, 23:00 Lisbon; call is 2026-12-17T23:00Z, so this is the 24 h reminder
const callReminder = { recipient: "demo-juniper", kind: "call_24h", subjectId: "mtg-1", dueSlot: "2026-12-16T23:00Z", isComplete: () => false };
const checkin = { recipient: "demo-oskar", kind: "checkin", subjectId: "wk-51", dueSlot: "2026-12-17", isComplete: () => false };
const paid = { recipient: "demo-juniper", kind: "payment_due", subjectId: "2027-01", dueSlot: "2026-12-17", isComplete: () => true };
console.log("Juniper call reminder:", decide(callReminder, now, juniper));
console.log("Juniper call reminder again:", decide(callReminder, now, juniper));
console.log("Oskar check-in:", decide(checkin, now, oskar));
console.log("Juniper payment (already verified):", decide(paid, now, juniper));
// DST check: 2027-03-14 US clocks spring forward; 13:30Z is 08:30 CDT (was 07:30 CST the day before)
console.log("Chicago hour at 13:30Z on 2027-03-13 / 03-14:", localHour(new Date("2027-03-13T13:30:00Z"), juniper.tz), "/", localHour(new Date("2027-03-14T13:30:00Z"), juniper.tz));
