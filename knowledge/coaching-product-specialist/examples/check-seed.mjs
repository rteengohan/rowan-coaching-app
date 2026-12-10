// Worked example: check that seed data is safely fictional before it ships.
// Run: node knowledge/coaching-product-specialist/examples/check-seed.mjs
import fs from "node:fs";
const raw = fs.readFileSync(new URL("./seed-week.json", import.meta.url), "utf8"); const d = JSON.parse(raw);
const problems = [];
for (const m of raw.matchAll(/[\w.+-]+@([\w-]+\.[\w.]+)/g)) if (!/^example\.(com|org|net)$/.test(m[1])) problems.push(`non-reserved email domain: ${m[0]}`);
if (/\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/.test(raw)) problems.push("phone-number-like string found");
for (const i of d.items) if (!/^[0-9a-f-]{36}$/.test(i.id)) problems.push(`item ${i.id} is not a UUID`);
const tzOk = z => { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return true; } catch { return false; } };
for (const c of [d.coach, ...d.clients]) if (!tzOk(c.tz)) problems.push(`bad tz ${c.tz}`);
const when = new Date(d.nextCall.startsUtc);
const fmt = tz => when.toLocaleString("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
const hour = tz => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(when));
const owner = d.clients.find(c => c.id === d.nextCall.client);
console.log(`${owner.name}'s next call: ${fmt(owner.tz)} (coach sees ${fmt(d.coach.tz)})`);
// Time-zone conflict check: what if the same slot were offered to the group member in Lisbon?
for (const c of d.clients.filter(c => c.id !== owner.id)) { const h = hour(c.tz);
  console.log(`same slot for ${c.name}: ${fmt(c.tz)} → ${h < 7 || h >= 21 ? "CONFLICT: outside 07:00–21:00 local, offer another time" : "ok"}`); }
console.log(problems.length ? "PROBLEMS:\n- " + problems.join("\n- ") : "seed data OK: fictional names, reserved domains, UUIDs, valid time zones");
process.exit(problems.length ? 1 : 0);
