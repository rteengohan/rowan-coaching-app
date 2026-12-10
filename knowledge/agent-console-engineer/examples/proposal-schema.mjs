// Worked example: validate Claude's structured proposal before storing it (updated 2026-12-10, Step 11 fix).
// Uses the SAME exact-path allowlist and content validators as the approval recheck (imported from
// approval-guard.mjs, so there is one source of truth). This is the first gate, and approval re-runs every check.
// Run: node knowledge/agent-console-engineer/examples/proposal-schema.mjs   (prints PASS/FAIL; exit 1 on any mismatch)
import { ALLOWLIST, CHECKIN_PATH, checkPath } from "./approval-guard.mjs";

const KEYS = ["summary", "risk", "files", "tests", "rollback"];
export const schema = {
  required: KEYS,
  risk: ["low", "medium", "high"],
  paths: [...ALLOWLIST.keys()],
  actions: [...new Set([...ALLOWLIST.values()].flatMap(rule => rule.actions))],
};

// Passed to Claude as output_config.format (structured outputs). The path and action enums keep Claude inside
// the allowlist. Content rules (ids, lengths, counts) are enforced by validate() below and again at approval.
// baseSha and expected blob shas are NOT in Claude's output: the server records them itself.
export const outputJsonSchema = {
  type: "object", additionalProperties: false, required: KEYS,
  properties: {
    summary: { type: "string" },
    risk: { type: "string", enum: schema.risk },
    files: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "action", "content"],
      properties: { path: { type: "string", enum: schema.paths }, action: { type: "string", enum: schema.actions }, content: { type: "string" } } } },
    tests: { type: "array", items: { type: "string" } },
    rollback: { type: "string" },
  },
};

const isPlain = v => v !== null && typeof v === "object" && !Array.isArray(v);

export function validate(p) {
  if (!isPlain(p)) return { ok: false, errors: ["proposal must be a JSON object"] };
  const e = [];
  for (const k of KEYS) if (!Object.hasOwn(p, k)) e.push(`missing ${k}`);
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) e.push(`unexpected key ${k}`);
  if (Object.hasOwn(p, "summary") && (typeof p.summary !== "string" || !p.summary.trim() || p.summary.length > 200)) e.push("summary must be 1..200 characters");
  if (Object.hasOwn(p, "risk") && !schema.risk.includes(p.risk)) e.push(`bad risk ${p.risk}`);
  if (!Array.isArray(p.files) || !p.files.length) e.push("files must be a non-empty array");
  else {
    const seen = new Set();
    p.files.forEach((f, i) => {
      if (!isPlain(f)) { e.push(`files[${i}] must be an object`); return; }
      const verdict = checkPath(f.path);
      if (verdict !== "ok") { e.push(`files[${i}].path ${f.path}: ${verdict}`); return; }
      if (seen.has(f.path)) { e.push(`files[${i}].path duplicate ${f.path}`); return; }
      seen.add(f.path);
      const rule = ALLOWLIST.get(f.path);
      if (!rule.actions.includes(f.action)) e.push(`files[${i}].action ${f.action} not allowed (allowed: ${rule.actions.join(", ")})`);
      else for (const err of rule.validate(f.content)) e.push(`files[${i}].content: ${err}`);
    });
  }
  if (Object.hasOwn(p, "tests") && (!Array.isArray(p.tests) || !p.tests.length || !p.tests.every(s => typeof s === "string" && s.trim())))
    e.push("tests must be a non-empty array of strings");
  if (Object.hasOwn(p, "rollback")) {
    if (typeof p.rollback !== "string" || !p.rollback.trim()) e.push("rollback must be text");
    else if (/\b(PRs?|pull requests?)\b/i.test(p.rollback)) e.push("rollback mentions a PR; the class flow has none (use: revert commit via the same flow)");
  }
  return e.length ? { ok: false, errors: e } : { ok: true };
}

// ── Demo with fictional data only. The good proposal rewords fictional q1 and adds no question. ──
const qfile = (questions, extra = {}) => JSON.stringify({ version: 1, questions, ...extra }, null, 2) + "\n";
const demoQs = [
  { id: "q1", text: "Demo question: fictional prompt one, reworded for the class demo?" },
  { id: "q2", text: "Demo question: fictional prompt two?" },
  { id: "q3", text: "Demo question: fictional prompt three?" },
];
const good = {
  summary: "Reword fictional demo question q1", risk: "low",
  files: [{ path: CHECKIN_PATH, action: "update", content: qfile(demoQs) }],
  tests: ["checkin-questions schema test", "npm test runs in the production build"],
  rollback: "Netlify instant rollback to the previous production deploy, or a revert commit via the same flow",
};

const cases = [
  ["good proposal (exact allowed path)",     good, true, []],
  ["legacy: src file + 'revert PR'",         { ...good, files: [{ path: "src/today/AskRowanButton.tsx", action: "update", content: "x" }], rollback: "revert PR" },
                                             false, ["not in allowlist", "mentions a PR"]],
  ["bad: traversal, bad risk, missing keys", { summary: "x", risk: "yolo", files: [{ path: "../.env", action: "chmod" }] },
                                             false, ["missing tests", "missing rollback", "bad risk yolo", "unsafe path"]],
  ["delete the allowed file",                { ...good, files: [{ path: CHECKIN_PATH, action: "delete" }] }, false, ["action delete not allowed"]],
  ["allowed path, extra key in content",     { ...good, files: [{ path: CHECKIN_PATH, action: "update", content: qfile(demoQs, { notes: "fictional" }) }] },
                                             false, ["no extra keys"]],
  ["lookalike .bak path",                    { ...good, files: [{ path: CHECKIN_PATH + ".bak", action: "update", content: qfile(demoQs) }] }, false, ["not in allowlist"]],
  ["Claude tries to set baseSha",            { ...good, baseSha: "base111" }, false, ["unexpected key baseSha"]],
];

let passed = 0;
cases.forEach(([label, proposal, expectOk, mustInclude], i) => {
  const res = validate(proposal);
  const text = (res.errors ?? []).join(" | ");
  const ok = res.ok === expectOk && mustInclude.every(s => text.includes(s));
  if (ok) passed++;
  console.log(`${i + 1} [${ok ? "PASS" : "FAIL"}] ${label.padEnd(40)}: ${JSON.stringify(res)}`);
});
console.log("path enum given to Claude:", JSON.stringify(outputJsonSchema.properties.files.items.properties.path.enum));
// A refusal or max_tokens stop never reaches validation: check stop_reason first.
for (const stop of ["end_turn", "refusal", "max_tokens"]) console.log(`stop_reason=${stop}:`, stop === "end_turn" ? "validate JSON" : "do not store; show reason, allow retry");
const fail = passed !== cases.length;
console.log(`SUMMARY: ${fail ? "FAIL" : "PASS"} (${passed}/${cases.length} cases matched expected verdicts)`);
if (fail) process.exit(1);
