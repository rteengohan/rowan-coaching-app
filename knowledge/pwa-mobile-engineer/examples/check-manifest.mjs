// Worked example: check a manifest against the documented install criteria (structure only; icons not fetched).
// Run: node knowledge/pwa-mobile-engineer/examples/check-manifest.mjs
import fs from "node:fs";
const m = JSON.parse(fs.readFileSync(new URL("./manifest.webmanifest", import.meta.url), "utf8"));
const checks = [
  ["name or short_name", !!(m.name || m.short_name)],
  ["icons include 192x192", m.icons?.some(i => i.sizes?.split(" ").includes("192x192"))],
  ["icons include 512x512", m.icons?.some(i => i.sizes?.split(" ").includes("512x512"))],
  ["start_url set", !!m.start_url],
  ["display standalone/fullscreen/minimal-ui (iOS needs standalone or fullscreen)", ["standalone", "fullscreen", "minimal-ui"].includes(m.display)],
  ["iOS Home Screen web app: display is standalone or fullscreen", ["standalone", "fullscreen"].includes(m.display)],
  ["manifest id set (iOS 16.4+ identity)", !!m.id],
  ["Android rich install: description + screenshots", !!m.description && (m.screenshots?.length ?? 0) > 0],
];
for (const [label, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
console.log("Not checked here: HTTPS, service worker fetch handler, icon files existing, engagement heuristic, real-device install.");
process.exit(checks.every(c => c[1]) ? 0 : 1);
