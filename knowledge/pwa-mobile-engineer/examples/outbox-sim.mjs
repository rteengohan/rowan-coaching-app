// Worked example: outbox retry with a flaky network; server upserts by client UUID so retries never duplicate.
// Run: node knowledge/pwa-mobile-engineer/examples/outbox-sim.mjs
import { randomUUID } from "node:crypto";
const server = new Map();                                  // id -> item (stands in for DB upsert)
let calls = 0;
async function upload(item) {                             // fails on 1st and 3rd attempt; the 2nd "fails" AFTER the server stored it (lost response)
  calls++;
  if (calls === 1) throw new Error("network down");
  server.set(item.id, { ...item, state: "sent" });         // upsert: same id overwrites, never adds
  if (calls === 2) throw new Error("response lost after write");
}
const outbox = [{ id: randomUUID(), kind: "video", state: "queued", attempts: 0 }];
for (let round = 1; round <= 4 && outbox.some(i => i.state !== "sent"); round++) {
  for (const item of outbox.filter(i => i.state !== "sent")) {
    item.attempts++;
    try { await upload(item); item.state = "sent"; } catch (e) { item.state = "queued"; item.lastError = e.message; }
    console.log(`round ${round}: attempt ${item.attempts} -> ${item.state}${item.lastError && item.state !== "sent" ? " (" + item.lastError + ")" : ""}`);
  }
}
console.log(`server items: ${server.size} (expected 1), upload calls: ${calls}`);
process.exit(server.size === 1 && outbox[0].state === "sent" ? 0 : 1);
