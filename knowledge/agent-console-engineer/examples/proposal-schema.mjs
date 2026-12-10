// Worked example: validate Claude's structured proposal before storing it (minimal hand-rolled validator).
// Run: node knowledge/agent-console-engineer/examples/proposal-schema.mjs
export const schema = { required: ["summary", "risk", "files", "tests", "rollback"], risk: ["low", "medium", "high"], actions: ["create", "update", "delete"] };
export function validate(p) {
  const e = [];
  for (const k of schema.required) if (!(k in p)) e.push(`missing ${k}`);
  if (p.risk && !schema.risk.includes(p.risk)) e.push(`bad risk ${p.risk}`);
  if (!Array.isArray(p.files) || !p.files.length) e.push("files must be a non-empty array");
  else p.files.forEach((f, i) => { if (typeof f.path !== "string" || f.path.includes("..") || f.path.startsWith("/")) e.push(`files[${i}].path unsafe`);
                                   if (!schema.actions.includes(f.action)) e.push(`files[${i}].action invalid`); });
  return e.length ? { ok: false, errors: e } : { ok: true };
}
const good = { summary: "Make Ask Rowan button 56px tall", risk: "low", files: [{ path: "src/today/AskRowanButton.tsx", action: "update", content: "..." }], tests: ["axe target-size"], rollback: "revert PR" };
const bad = { summary: "x", risk: "yolo", files: [{ path: "../.env", action: "chmod" }] };
console.log("good proposal:", JSON.stringify(validate(good)));
console.log("bad proposal: ", JSON.stringify(validate(bad)));
// A refusal or max_tokens stop never reaches validation: check stop_reason first.
for (const stop of ["end_turn", "refusal", "max_tokens"]) console.log(`stop_reason=${stop}:`, stop === "end_turn" ? "validate JSON" : "do not store; show reason, allow retry");
