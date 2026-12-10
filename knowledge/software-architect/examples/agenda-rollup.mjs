// Worked example: the agenda roll-up rule (fictional data).
// Agenda = shared items not resolved + previous call's actions not done. Private drafts never appear.
// Run: node knowledge/software-architect/examples/agenda-rollup.mjs
const items = [
  { id: "a1", client: "demo-juniper", visibility: "shared",  status: "queued_for_call", text: "Knee caves on squat?" },
  { id: "a2", client: "demo-juniper", visibility: "private", status: "draft",           text: "(draft, not shared)" },
  { id: "a3", client: "demo-juniper", visibility: "shared",  status: "resolved",        text: "Grip width" },
  { id: "a4", client: "demo-juniper", visibility: "shared",  status: "answered",        text: "Rest time between sets" },
];
const prevActions = [{ id: "x1", text: "Film side-view squat", done: false }, { id: "x2", text: "Walk 20 min x3", done: true }];
const agenda = {
  items: items.filter(i => i.visibility === "shared" && i.status !== "resolved").map(i => `${i.id}: ${i.text} [${i.status}]`),
  carriedActions: prevActions.filter(a => !a.done).map(a => `${a.id}: ${a.text}`),
};
console.log(JSON.stringify(agenda, null, 2));
console.assert(!agenda.items.some(s => s.startsWith("a2")), "private draft leaked");
console.assert(agenda.items.length === 2 && agenda.carriedActions.length === 1, "unexpected agenda size");
console.log("assertions passed");
