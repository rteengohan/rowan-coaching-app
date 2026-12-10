// Worked example: the server-side approval recheck for the required class flow.
// One explicit super-admin approval; the server rechecks authorization, diff hash, allowed paths,
// expected file version and rate limits, and makes the commit idempotent. Fictional data; GitHub is simulated.
// Run: node knowledge/agent-console-engineer/examples/approval-guard.mjs
import crypto from "node:crypto";
const ALLOW = [/^src\//, /^public\//, /^docs\//, /^tests?\//];
const HUMAN_ONLY = [/^netlify\.toml$/, /auth/i, /payment/i, /rls|polic(y|ies)|migrations?\//i, /^\.github\//];
const DENY = [/(^|\/)\.env/, /secret|private[-_]?key|\.pem$/i, /^private\//, /^brief/i];
export const diffHash = files => crypto.createHash("sha256").update(JSON.stringify(files.map(f => [f.path, f.action, f.content]))).digest("hex");
const pathVerdict = p => DENY.some(r => r.test(p)) ? "denied" : HUMAN_ONLY.some(r => r.test(p)) ? "human-developer-only" : ALLOW.some(r => r.test(p)) ? "ok" : "not in allowlist";

// --- simulated state (stands in for Supabase rows and the GitHub repo) ---
const repo = { head: "base111", blobs: { "src/today/AskRowanButton.tsx": "blobA", "docs/decisions.md": "blobB" }, commits: [] };
const applied = new Map();                       // proposalId -> commit sha (idempotency)
const approvals = [];                            // timestamps of committed approvals (rate limit)
const LIMIT = { perHour: 3 };

export function approve({ session, proposal, approvedHash, now }) {
  if (!session?.valid || session.claims?.super_admin !== true) return "blocked: not authorized";
  if (applied.has(proposal.id)) return `already applied: ${applied.get(proposal.id)} (no second commit)`;
  if (diffHash(proposal.files) !== approvedHash) return "blocked: diff changed after approval";
  const bad = proposal.files.map(f => [f.path, pathVerdict(f.path)]).filter(([, v]) => v !== "ok");
  if (bad.length) return "blocked: path " + bad.map(([p, v]) => `${p} (${v})`).join(", ");
  if (repo.head !== proposal.baseSha) return "blocked: stale (main moved), regenerate";
  for (const f of proposal.files) if (f.action !== "create" && repo.blobs[f.path] !== proposal.expectedBlobs[f.path]) return `blocked: stale file version ${f.path}`;
  if (approvals.filter(t => now - t < 3600e3).length >= LIMIT.perHour) return "blocked: rate limit (approvals per hour)";
  // GitHub: blobs -> tree -> commit(parents:[baseSha]) -> PATCH refs/heads/main {force:false} (fast-forward only)
  const commit = "c" + crypto.createHash("sha1").update(proposal.id + repo.head).digest("hex").slice(0, 6);   // deterministic stand-in
  if (repo.head !== proposal.baseSha) return "blocked: 409/422 from fast-forward update";
  repo.head = commit; repo.commits.push(commit); applied.set(proposal.id, commit); approvals.push(now);
  return `committed ${commit} to main → Netlify production deploy (no Deploy Preview)`;
}

const rowan = { valid: true, claims: { super_admin: true } }, client = { valid: true, claims: { role: "client" } };
const mk = (id, files) => ({ id, baseSha: repo.head, files, expectedBlobs: Object.fromEntries(files.map(f => [f.path, repo.blobs[f.path]])) });
let t = Date.parse("2026-12-10T15:00:00Z");
const p1 = mk("p1", [{ path: "src/today/AskRowanButton.tsx", action: "update", content: "/* 56px button */" }]);
const h1 = diffHash(p1.files);
console.log("1 client tries to approve      :", approve({ session: client, proposal: p1, approvedHash: h1, now: t }));
const p1tampered = { ...p1, files: [{ ...p1.files[0], content: "/* sneaky */" }] };
console.log("2 diff changed after approval  :", approve({ session: rowan, proposal: p1tampered, approvedHash: h1, now: t }));
console.log("3 Rowan approves once          :", approve({ session: rowan, proposal: p1, approvedHash: h1, now: t }));
console.log("4 double tap / network retry   :", approve({ session: rowan, proposal: p1, approvedHash: h1, now: t + 1 }));
const stale = { ...mk("p2", [{ path: "docs/decisions.md", action: "update", content: "D23" }]), baseSha: "base111" };
console.log("5 proposal made before p1      :", approve({ session: rowan, proposal: stale, approvedHash: diffHash(stale.files), now: t + 2 }));
const risky = mk("p3", [{ path: ".env.production", action: "update", content: "x" }, { path: "src/auth/session.ts", action: "update", content: "x" }]);
console.log("6 risky paths                  :", approve({ session: rowan, proposal: risky, approvedHash: diffHash(risky.files), now: t + 3 }));
for (const id of ["p4", "p5", "p6"]) { const p = mk(id, [{ path: `docs/note-${id}.md`, action: "create", content: id }]);
  console.log(`7 approval ${id} within the hour :`, approve({ session: rowan, proposal: p, approvedHash: diffHash(p.files), now: t + 10 })); }
console.log(`commits on main: ${repo.commits.length} (expected 3: p1, p4, p5; p6 rate-limited)`);
