#!/usr/bin/env node
// Generates src/generated/team.json from .claude/agents/*.md, knowledge/<id>/{docs,examples}
// and the table in docs/step-12-contributions.md. Zero dependencies. Deterministic output.
// Usage: node scripts/gen-team.mjs [--date YYYY-MM-DD]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const listFiles = (p) =>
  existsSync(join(root, p))
    ? readdirSync(join(root, p), { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name).sort()
    : [];

const unquote = (v) => v.trim().replace(/^"(.*)"$/s, "$1").replace(/^'(.*)'$/s, "$1");

function parseAgent(file) {
  const text = read(`.claude/agents/${file}`);
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: no frontmatter`);
  const fm = {};
  let list = null;
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+-\s+(.+)$/);
    if (item && list) { list.push(unquote(item[1])); continue; }
    const kv = line.match(/^([A-Za-z]+):\s*(.*)$/);
    if (!kv) continue;
    if (kv[2] === "") { list = fm[kv[1]] = []; } else { list = null; fm[kv[1]] = unquote(kv[2]); }
  }
  const desc = fm.description || "";
  const dm = desc.match(/^(.+?)\s+—\s+(.*)$/s);
  const firstName = dm ? dm[1].trim() : fm.name;
  let role = (dm ? dm[2] : desc).replace(/\s*Use for Rowan Coaching work.*$/s, "").trim();
  const pm = m[2].match(/^[-*]\s*\*\*Personality:\*\*\s*(.+)$/m);
  const personality = pm ? pm[1].trim() : "";
  if (!["opus", "sonnet", "haiku"].includes(fm.model)) throw new Error(`${file}: model must be an alias`);
  return {
    id: fm.name, name: firstName, firstName, role, personality, model: fm.model,
    skills: Array.isArray(fm.skills) ? fm.skills : [],
    knowledge: { docs: listFiles(`knowledge/${fm.name}/docs`), examples: listFiles(`knowledge/${fm.name}/examples`) },
    step12: [],
  };
}

const agents = readdirSync(join(root, ".claude/agents")).filter((f) => f.endsWith(".md")).sort().map(parseAgent);
const byId = new Map(agents.map((a) => [a.id, a]));

// Roster order = row order of the table in docs/agent-brains.md.
const order = [...read("docs/agent-brains.md").matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((x) => x[1]);
const rank = (id) => (order.includes(id) ? order.indexOf(id) : 999);
agents.sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));

// Contributions table: | Wave | Agent (id) | Task | Files | Verified | Reviewer |
const contrib = read("docs/step-12-contributions.md");
for (const line of contrib.split(/\r?\n/)) {
  if (!line.startsWith("|")) continue;
  const cells = line.split("|").slice(1, -1).map((c) => c.trim());
  if (cells.length < 5) continue;
  const idm = cells[1].match(/\(([a-z0-9-]+)\)/);
  const agent = idm && byId.get(idm[1]);
  if (agent) agent.step12.push({ task: cells[2], files: cells[3], verified: cells[4] });
}

const argDate = process.argv.indexOf("--date");
const dates = [...contrib.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((x) => x[1]).sort();
const generatedAt = argDate > -1 ? process.argv[argDate + 1] : dates.at(-1) || "2026-12-10";
if (!/^\d{4}-\d{2}-\d{2}$/.test(generatedAt)) throw new Error("--date must be YYYY-MM-DD");

mkdirSync(join(root, "src/generated"), { recursive: true });
writeFileSync(join(root, "src/generated/team.json"), JSON.stringify({ generatedAt, agents }, null, 2) + "\n");
console.log(`team.json: ${agents.length} agents, generatedAt ${generatedAt}`);
