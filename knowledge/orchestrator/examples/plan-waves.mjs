// Worked example: turn a task graph into parallel "waves" (fictional Step tasks).
// Run: node knowledge/orchestrator/examples/plan-waves.mjs
const tasks = {
  "flows":         { owner: "ux-designer-apple-hig", deps: [] },
  "tokens":        { owner: "ui-designer-apple-liquid-glass", deps: [] },
  "schema":        { owner: "software-architect", deps: [] },
  "seed-week":     { owner: "coaching-product-specialist", deps: [] },
  "rls-tests":     { owner: "security-engineer", deps: ["schema"] },
  "outbox":        { owner: "pwa-mobile-engineer", deps: ["schema"] },
  "capture-ui":    { owner: "media-video-engineer", deps: ["flows", "tokens", "outbox"] },
  "e2e-handoff":   { owner: "qa-engineer", deps: ["capture-ui", "seed-week", "rls-tests"] },
};
const done = new Set(); const waves = [];
while (done.size < Object.keys(tasks).length) {
  const ready = Object.entries(tasks).filter(([k, t]) => !done.has(k) && t.deps.every(d => done.has(d)));
  if (!ready.length) throw new Error("cycle in task graph");
  waves.push(ready.map(([k, t]) => `${k} (${t.owner})`)); ready.forEach(([k]) => done.add(k));
}
waves.forEach((w, i) => console.log(`Wave ${i + 1} [parallel]: ${w.join(", ")}`));
// Peer reviewer = a different specialty; security reviews schema/RLS work.
const reviewer = { "software-architect": "security-engineer", "security-engineer": "software-architect",
  "pwa-mobile-engineer": "qa-engineer", "media-video-engineer": "pwa-mobile-engineer",
  "ux-designer-apple-hig": "ui-designer-apple-liquid-glass", "ui-designer-apple-liquid-glass": "ux-designer-apple-hig",
  "coaching-product-specialist": "ux-designer-apple-hig", "qa-engineer": "orchestrator" };
for (const [k, t] of Object.entries(tasks)) console.log(`review ${k}: ${reviewer[t.owner]}`);
