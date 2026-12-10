// Worked example: decide where a job belongs given Netlify's documented limits.
// Run: node knowledge/netlify-engineer/examples/route-by-limits.mjs
const LIMITS = { syncSec: 60, scheduledSec: 30, backgroundSec: 900, bufferedMB: 6, backgroundPayloadKB: 256 };
export function route({ name, seconds, payloadMB = 0, scheduled = false }) {
  if (payloadMB > LIMITS.bufferedMB) return `${name}: too big for a function (${payloadMB} MB > 6 MB) → direct signed upload to Supabase Storage`;
  if (scheduled && seconds > LIMITS.scheduledSec) return `${name}: scheduled limit is 30 s → scheduled fn enqueues, background fn processes`;
  if (seconds > LIMITS.backgroundSec) return `${name}: exceeds 15 min → split into batches`;
  if (seconds > LIMITS.syncSec) return `${name}: > 60 s → background function, UI polls status`;
  return `${name}: synchronous function OK`;
}
for (const j of [
  { name: "OFF barcode lookup", seconds: 2 },
  { name: "60 s form video upload", seconds: 20, payloadMB: 45 },
  { name: "Claude change proposal", seconds: 120 },
  { name: "reminder dispatch (500 due)", seconds: 75, scheduled: true },
  { name: "Stripe webhook", seconds: 1 },
]) console.log(route(j));
