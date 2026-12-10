// Project validator: checks every .claude/agents/*.md against our rules and cross-references
// skills, knowledge folders and docs/agent-brains.md. Run from repo root:
//   node knowledge/agent-builder/examples/validate-agents.mjs
import fs from "node:fs"; import path from "node:path";
const root = process.cwd(); const errs = []; const rows = [];
const ALLOWED = new Set(["name","description","tools","disallowedTools","model","permissionMode","maxTurns","skills","mcpServers","hooks","memory","background","effort","isolation","color","initialPrompt","omitClaudeMd","autoCompactWindow","experimental"]);
const MODELS = new Set(["opus","sonnet","haiku","fable","inherit"]);
function fm(file) {
  const t = fs.readFileSync(file, "utf8");
  if (!t.startsWith("---\n")) return [null, t];
  const end = t.indexOf("\n---", 4); const y = t.slice(4, end).split("\n"); const o = {}; let list = null;
  for (const l of y) {
    const m = l.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (m) { list = null; let v = m[2]; if (v === "") { o[m[1]] = []; list = m[1]; continue; }
      if (v.startsWith('"')) v = JSON.parse(v); o[m[1]] = v; }
    else if (list && /^\s+-\s+/.test(l)) o[list].push(l.replace(/^\s+-\s+/, "").trim());
  }
  return [o, t.slice(end + 4)];
}
const agentDir = path.join(root, ".claude/agents");
const brains = fs.existsSync(path.join(root, "docs/agent-brains.md")) ? fs.readFileSync(path.join(root, "docs/agent-brains.md"), "utf8") : "";
for (const f of fs.readdirSync(agentDir).filter(f => f.endsWith(".md")).sort()) {
  const [o, body] = fm(path.join(agentDir, f)); const id = f.replace(/\.md$/, "");
  if (!o) { errs.push(`${f}: no frontmatter on line 1`); continue; }
  for (const k of Object.keys(o)) if (!ALLOWED.has(k)) errs.push(`${f}: unknown field '${k}' (would be ignored)`);
  if (o.name !== id) errs.push(`${f}: name '${o.name}' != filename`);
  if (!o.description) errs.push(`${f}: missing description`);
  if (/^-|:/.test(o.name || "")) errs.push(`${f}: invalid name`);
  if (!MODELS.has(o.model) && !/^claude-/.test(o.model || "")) errs.push(`${f}: bad model '${o.model}'`);
  for (const s of o.skills || []) if (!fs.existsSync(path.join(root, ".claude/skills", s, "SKILL.md"))) errs.push(`${f}: skill '${s}' missing`);
  const k = path.join(root, "knowledge", id);
  for (const sub of ["docs", "examples"]) { const d = path.join(k, sub);
    if (!fs.existsSync(d) || !fs.readdirSync(d).length) errs.push(`${f}: knowledge/${id}/${sub} missing or empty`); }
  const nEx = fs.existsSync(path.join(k, "examples")) ? fs.readdirSync(path.join(k, "examples")).filter(x => !/^RESULTS|^fixtures$/.test(x)).length : 0;
  if (nEx < 2) errs.push(`${f}: needs 2-3 worked examples, found ${nEx}`);
  if (!body.includes("## Before you answer") || !body.includes(`knowledge/${id}/`)) errs.push(`${f}: missing 'Before you answer' pointing at its knowledge folder`);
  const first = (body.match(/You are \*\*([^*]+)\*\*/) || [])[1];
  if (brains) { const row = brains.split("\n").find(r => r.includes(`\`${id}\``));
    if (!row) errs.push(`agent-brains.md: no row for ${id}`);
    else { if (!row.includes(first)) errs.push(`agent-brains.md: first name for ${id} != ${first}`);
           if (!row.includes(`\`${o.model}\``)) errs.push(`agent-brains.md: model for ${id} != ${o.model}`);
           if (!row.includes(`knowledge/${id}/`)) errs.push(`agent-brains.md: knowledge folder missing for ${id}`); } }
  rows.push(`${id.padEnd(34)} ${String(first).padEnd(7)} ${o.model.padEnd(7)} skills=${(o.skills||[]).length}`);
}
for (const s of fs.readdirSync(path.join(root, ".claude/skills"))) {
  const p = path.join(root, ".claude/skills", s, "SKILL.md");
  if (!fs.existsSync(p)) { errs.push(`skill ${s}: no SKILL.md`); continue; }
  const [o] = fm(p); if (!o?.description) errs.push(`skill ${s}: no description`);
  if (o?.["disable-model-invocation"]) errs.push(`skill ${s}: disable-model-invocation blocks preloading`);
}
console.log(rows.join("\n"));
console.log(errs.length ? `\n${errs.length} problem(s):\n- ` + errs.join("\n- ") : `\nOK: ${rows.length} agents, all skills, knowledge folders and agent-brains rows check out.`);
process.exit(errs.length ? 1 : 0);
