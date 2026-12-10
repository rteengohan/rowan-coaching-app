// Worked example: the server-side approval recheck for the required class flow.
// Updated 2026-12-10 (Step 11 fix after Rowan's review):
//   - The path allowlist is an EXACT list of schema-validated PUBLIC CONTENT files (no prefixes, no globs).
//   - Authorization follows the Step 11 rule: the user's own access token is validated by Supabase Auth
//     (GET {SUPABASE_URL}/auth/v1/user, apikey = SUPABASE_PUBLISHABLE_KEY, Authorization: Bearer <user token>),
//     then the caller's own public.profiles row is read under RLS and must have is_super_admin === true.
//     No service-role / secret / admin key anywhere. Here the session stand-in is { valid, profile: { is_super_admin } }.
// One explicit super-admin approval. The server rechecks authorization, diff hash, allowed paths and content schema,
// the expected file version and rate limits, and uses an idempotency key so a double tap commits once.
// Fictional data only. Supabase and GitHub are simulated, and nothing here touches the network.
// Run: node knowledge/agent-console-engineer/examples/approval-guard.mjs   (prints PASS/FAIL; exit 1 on any mismatch)
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";

// ── 1. Exact-path allowlist ─────────────────────────────────────────────────────────────────────
// The ONLY files the console may touch. Each is public content, matched exactly (case-sensitive),
// with its own content validator and allowed actions. Everything else stays outside the console:
// code, auth, secrets, billing/payments, migrations, .github/, netlify.toml, supabase/, src/, tests, docs, public/.
// Adding an entry here is a human code change, reviewed by Ines and Vera.
export const CHECKIN_PATH = "content/checkin-questions.json";

const QID = /^q[0-9]{1,3}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
const MAX_BYTES = 8 * 1024;
const isPlain = v => v !== null && typeof v === "object" && !Array.isArray(v);
const exactKeys = (o, keys) => Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));

// Schema: {version: 1, questions: [{id: /^q[0-9]{1,3}$/, text: 1..200 chars}]}, 1..12 questions, unique ids, no extra keys.
export function validateCheckinQuestions(content) {
  if (typeof content !== "string") return ["content must be a string"];
  if (Buffer.byteLength(content, "utf8") > MAX_BYTES) return [`file larger than ${MAX_BYTES} bytes`];
  let parsed;
  try { parsed = JSON.parse(content); } catch { return ["not valid JSON"]; }
  if (!isPlain(parsed) || !exactKeys(parsed, ["version", "questions"])) return ["top level must be exactly {version, questions} (no extra keys)"];
  const errors = [];
  if (parsed.version !== 1) errors.push("version must be 1");
  if (!Array.isArray(parsed.questions)) return [...errors, "questions must be an array"];
  if (parsed.questions.length < 1 || parsed.questions.length > 12) errors.push(`questions must have 1..12 items (got ${parsed.questions.length})`);
  const seen = new Set();
  parsed.questions.forEach((q, i) => {
    if (!isPlain(q) || !exactKeys(q, ["id", "text"])) { errors.push(`questions[${i}] must be exactly {id, text} (no extra keys)`); return; }
    if (typeof q.id !== "string" || !QID.test(q.id)) errors.push(`questions[${i}].id must match /^q[0-9]{1,3}$/`);
    else if (seen.has(q.id)) errors.push(`questions[${i}].id duplicates ${q.id}`);
    else seen.add(q.id);
    if (typeof q.text !== "string" || q.text.trim().length === 0 || q.text.length > 200) errors.push(`questions[${i}].text must be 1..200 characters`);
    else if (CONTROL.test(q.text)) errors.push(`questions[${i}].text contains control characters`);
  });
  return errors;
}

// path -> { validate: content validator, actions: allowed actions }. Update only: the file is created by a
// human developer, and the console never creates, deletes or renames.
export const ALLOWLIST = new Map([
  [CHECKIN_PATH, { validate: validateCheckinQuestions, actions: ["update"] }],
]);

// These categories only explain WHY a path was refused. The decision is the exact-match lookup above.
const DENIED = [/(^|\/)\.env/i, /secret|private[-_]?key|\.pem$|\.key$/i, /^private\//, /(^|\/)brief/i];
const HUMAN_ONLY = [/^src\//, /^tests?\//, /\.test\.[cm]?[jt]sx?$/, /^docs\//, /^public\//, /^supabase\//, /migrations?\//,
  /^\.github\//, /^netlify\.toml$/, /^netlify\//, /auth/i, /payment|billing|stripe/i, /^package(-lock)?\.json$/];

export function checkPath(p) {
  if (typeof p !== "string" || p.length === 0 || p.length > 200) return "unsafe path";
  // Refuse non-canonical paths BEFORE matching: backslash, control chars, leading "/", and "", "." or ".." segments.
  if (/[\\\u0000-\u001f\u007f]/.test(p) || p.startsWith("/") || p.split("/").some(s => s === "" || s === "." || s === ".."))
    return "unsafe path (traversal or non-canonical)";
  if (ALLOWLIST.has(p)) return "ok";
  if (DENIED.some(re => re.test(p))) return "not in allowlist; denied (secrets/private)";
  if (HUMAN_ONLY.some(re => re.test(p))) return "not in allowlist; human developer only";
  return "not in allowlist";
}

export const diffHash = files => crypto.createHash("sha256")
  .update(JSON.stringify(files.map(f => [f?.path, f?.action, f?.content]))).digest("hex");
const sha1 = s => crypto.createHash("sha1").update(String(s)).digest("hex").slice(0, 6);

// ── 2. Simulated state (stands in for Supabase rows and the GitHub repo) ──────────────────────
const repo = { head: "base111", blobs: { [CHECKIN_PATH]: "blobQ0", "src/today/AskRowanButton.tsx": "blobA", "docs/decisions.md": "blobB" }, commits: [] };
const applied = new Map();   // proposalId -> commit sha (idempotency)
const approvals = [];        // timestamps of committed approvals (rate limit)
const audit = [];            // every attempt: when, proposal id, approved hash, verdict, commit (no content, no secrets)
const LIMIT = { perHour: 3 };
const r = (code, msg, extra = {}) => ({ code, msg, ...extra });

// ── 3. The recheck, in order. Stop at the first failure and commit nothing. ────────────────────
function recheckAndCommit({ session, proposal, approvedHash, now }) {
  // a. Authorization. The session comes from the Step 11 check: /auth/v1/user accepted the user's token (valid),
  //    and the caller's OWN profiles row, read under RLS, says is_super_admin === true (strict boolean).
  if (session?.valid !== true || session.profile?.is_super_admin !== true) return r("not-authorized", "blocked: not authorized");
  if (!isPlain(proposal) || typeof proposal.id !== "string" || !Array.isArray(proposal.files) || proposal.files.length === 0)
    return r("invalid-proposal", "blocked: malformed proposal");
  // f. Idempotency, checked early so a double tap returns the first result instead of "stale".
  if (applied.has(proposal.id)) return r("already-applied", `already applied: ${applied.get(proposal.id)} (no second commit)`);
  // b. Integrity: exactly the diff Rowan saw.
  if (diffHash(proposal.files) !== approvedHash) return r("diff-changed", "blocked: diff changed after approval");
  const paths = proposal.files.map(f => f?.path);
  if (new Set(paths).size !== paths.length) return r("invalid-proposal", "blocked: the same path appears twice");
  // c1. Allowed paths: exact match only. One bad path blocks the whole proposal.
  const bad = proposal.files.map(f => [f?.path, checkPath(f?.path)]).filter(([, v]) => v !== "ok");
  if (bad.length) return r("bad-path", "blocked: path " + bad.map(([p, v]) => `${p} (${v})`).join(", "));
  // c2. Allowed action and c3. content schema, re-run here even though they also ran at proposal time.
  for (const f of proposal.files) {
    const rule = ALLOWLIST.get(f.path);
    if (!rule.actions.includes(f.action)) return r("bad-action", `blocked: action "${f.action}" not allowed on ${f.path} (allowed: ${rule.actions.join(", ")})`);
    const errs = rule.validate(f.content);
    if (errs.length) return r("invalid-content", `blocked: ${f.path} fails its schema: ${errs.join("; ")}`);
  }
  // d. Expected file version: main's head and each target blob are still what the proposal was built on.
  if (repo.head !== proposal.baseSha) return r("stale-head", "blocked: stale (main moved), regenerate");
  for (const f of proposal.files)
    if (repo.blobs[f.path] !== proposal.expectedBlobs?.[f.path]) return r("stale-blob", `blocked: stale file version ${f.path}, regenerate`);
  // e. Rate limit.
  if (approvals.filter(ts => now - ts < 3600e3).length >= LIMIT.perHour) return r("rate-limit", "blocked: rate limit (approvals per hour)");
  // GitHub: blobs -> tree -> commit(parents:[baseSha]) -> PATCH refs/heads/main {force:false} (fast-forward only).
  const commit = "c" + sha1(proposal.id + repo.head);   // deterministic stand-in
  if (repo.head !== proposal.baseSha) return r("stale-head", "blocked: 409/422 from fast-forward update (force:false)");
  for (const f of proposal.files) repo.blobs[f.path] = "b" + sha1(f.content);
  repo.head = commit; repo.commits.push(commit); applied.set(proposal.id, commit); approvals.push(now);
  return r("committed", `committed ${commit} to main → Netlify production deploy (no Deploy Preview)`, { commit });
}

// Fail closed: any exception means nothing is committed. Every attempt is audited.
export function approve(args) {
  let res;
  try { res = recheckAndCommit(args ?? {}); } catch { res = r("error", "blocked: internal error, nothing committed"); }
  audit.push({ at: Number.isFinite(args?.now) ? new Date(args.now).toISOString() : null, proposalId: args?.proposal?.id ?? null,
    approvedHash: args?.approvedHash ?? null, verdict: res.code, commit: res.commit ?? null });
  return res;
}

// ── 4. Demo with fictional data. It only runs when this file is executed directly. ─────────────────
function runDemo() {
  const t = Date.parse("2026-12-10T15:00:00Z");
  const rowan   = { valid: true,  profile: { is_super_admin: true } };    // fictional super admin
  const client  = { valid: true,  profile: { is_super_admin: false } };   // fictional signed-in client
  const noRow   = { valid: true,  profile: null };                        // no own profile row visible under RLS
  const forged  = { valid: false, profile: { is_super_admin: true } };    // /auth/v1/user rejected the token
  const stringy = { valid: true,  profile: { is_super_admin: "true" } };  // not a strict boolean

  // Fictional base file: three obviously fake demo questions. The demo only rewords them and never adds a question.
  const QA = "Demo question: fictional prompt one?", QB = "Demo question: fictional prompt two?", QC = "Demo question: fictional prompt three?";
  const qs = (...texts) => texts.map((text, i) => ({ id: `q${i + 1}`, text }));
  const qfile = (questions, extra = {}) => JSON.stringify({ version: 1, questions, ...extra }, null, 2) + "\n";
  const upd = (path, content) => ({ path, action: "update", content });
  const mk = (id, files) => ({ id, baseSha: repo.head, files, expectedBlobs: Object.fromEntries(files.map(f => [f.path, repo.blobs[f.path]])) });
  const go = (proposal, session = rowan, dt = 0) => approve({ session, proposal, approvedHash: diffHash(proposal.files), now: t + dt });

  const p1 = mk("p1", [upd(CHECKIN_PATH, qfile(qs("Demo question: fictional prompt one, reworded for the class demo?", QB, QC)))]);
  const h1 = diffHash(p1.files);
  const p2early = mk("p2", [upd(CHECKIN_PATH, qfile(qs(QA, "Demo question: fictional prompt two, reworded?", QC)))]);   // built before p1 lands
  const pathCase = (label, path) => [label, "bad-path", () => go(mk(`x:${path}`, [upd(path, "x")]))];
  const contentCase = (label, content) => [label, "invalid-content", () => go(mk(`x:${label}`, [upd(CHECKIN_PATH, content)]))];
  const longText = "Demo question: " + "fictional ".repeat(20);                                       // 215 chars
  const thirteen = qs(...Array.from({ length: 13 }, (_, i) => `Demo question: fictional prompt ${i + 1}?`));

  const cases = [
    ["anonymous (no session)",                    "not-authorized",  () => approve({ session: null, proposal: p1, approvedHash: h1, now: t })],
    ["signed-in client tries to approve",         "not-authorized",  () => approve({ session: client, proposal: p1, approvedHash: h1, now: t })],
    ["no own profile row under RLS",              "not-authorized",  () => approve({ session: noRow, proposal: p1, approvedHash: h1, now: t })],
    ["token rejected, forged is_super_admin",     "not-authorized",  () => approve({ session: forged, proposal: p1, approvedHash: h1, now: t })],
    ['is_super_admin is the string "true"',       "not-authorized",  () => approve({ session: stringy, proposal: p1, approvedHash: h1, now: t })],
    ["diff changed after approval",               "diff-changed",    () => approve({ session: rowan, now: t, approvedHash: h1,
                                                                          proposal: { ...p1, files: [upd(CHECKIN_PATH, qfile(qs("Demo question: tampered?", QB, QC)))] } })],
    ["Rowan approves once (reword fictional q1)", "committed",       () => approve({ session: rowan, proposal: p1, approvedHash: h1, now: t })],
    ["double tap / network retry",                "already-applied", () => approve({ session: rowan, proposal: p1, approvedHash: h1, now: t + 1 })],
    ["proposal made before p1 (main moved)",      "stale-head",      () => go(p2early, rowan, 2)],
    ["file changed since proposal (blob sha)",    "stale-blob",      () => go({ ...mk("p3", [upd(CHECKIN_PATH, qfile(qs(QA, QB, "Demo question: fictional prompt three, reworded?")))]),
                                                                          expectedBlobs: { [CHECKIN_PATH]: "blobQ0" } }, rowan, 3)],
    pathCase("src code: src/today/AskRowanButton.tsx", "src/today/AskRowanButton.tsx"),
    pathCase("docs: docs/decisions.md",                "docs/decisions.md"),
    pathCase("tests: tests/x.test.ts",                 "tests/x.test.ts"),
    pathCase("public: public/manifest.webmanifest",    "public/manifest.webmanifest"),
    pathCase("migration: supabase/migrations/x.sql",   "supabase/migrations/x.sql"),
    pathCase("workflow: .github/workflows/x.yml",      ".github/workflows/x.yml"),
    pathCase("netlify.toml",                           "netlify.toml"),
    pathCase("secrets: .env",                          ".env"),
    pathCase("traversal: content/../src/x.ts",         "content/../src/x.ts"),
    pathCase("dot segment: ./content/checkin-...json", "./content/checkin-questions.json"),
    pathCase("absolute: /content/checkin-...json",     "/content/checkin-questions.json"),
    pathCase("backslash: content\\checkin-...json",    "content\\checkin-questions.json"),
    pathCase("lookalike: ...checkin-questions.json.bak", "content/checkin-questions.json.bak"),
    pathCase("case lookalike: Content/checkin-...json", "Content/checkin-questions.json"),
    ["mixed: allowed file + src/x.ts",            "bad-path",        () => go(mk("x:mixed", [upd(CHECKIN_PATH, qfile(qs(QA, QB, QC))), upd("src/x.ts", "x")]))],
    ["same allowed file listed twice",            "invalid-proposal",() => go(mk("x:dup", [upd(CHECKIN_PATH, qfile(qs(QA))), upd(CHECKIN_PATH, qfile(qs(QB)))]))],
    ["delete the allowed file",                   "bad-action",      () => go(mk("x:delete", [{ path: CHECKIN_PATH, action: "delete" }]))],
    ["create (overwrite) the allowed file",       "bad-action",      () => go(mk("x:create", [{ path: CHECKIN_PATH, action: "create", content: qfile(qs(QA, QB, QC)) }]))],
    contentCase("schema: extra top-level key",    qfile(qs(QA, QB, QC), { notes: "fictional" })),
    contentCase("schema: extra key in a question", qfile([{ id: "q1", text: QA, answer: "fictional" }])),
    contentCase("schema: text too long (215)",    qfile([{ id: "q1", text: longText }])),
    contentCase("schema: 13 questions",           qfile(thirteen)),
    contentCase("schema: bad id question1",       qfile([{ id: "question1", text: QA }])),
    contentCase("schema: duplicate id q1",        qfile([{ id: "q1", text: QA }, { id: "q1", text: QB }])),
    contentCase("schema: version 2",              qfile(qs(QA), { version: 2 })),
    contentCase("schema: empty questions",        qfile([])),
    contentCase("schema: not JSON",               "{ version: 1 }"),
    ["approval p4 within the hour",               "committed",       () => go(mk("p4", [upd(CHECKIN_PATH, qfile(qs(QA, "Demo question: fictional prompt two (edit p4)?", QC)))]), rowan, 10)],
    ["approval p5 within the hour",               "committed",       () => go(mk("p5", [upd(CHECKIN_PATH, qfile(qs(QA, "Demo question: fictional prompt two (edit p5)?", QC)))]), rowan, 10)],
    ["approval p6 within the hour",               "rate-limit",      () => go(mk("p6", [upd(CHECKIN_PATH, qfile(qs(QA, "Demo question: fictional prompt two (edit p6)?", QC)))]), rowan, 10)],
  ];

  let passed = 0;
  cases.forEach(([label, expect, run], i) => {
    const res = run();
    const ok = res.code === expect;
    if (ok) passed++;
    console.log(`${String(i + 1).padStart(2)} [${ok ? "PASS" : "FAIL"}] ${label.padEnd(44)}: ${res.msg}${ok ? "" : `   <-- expected ${expect}, got ${res.code}`}`);
  });
  const commitsOk = repo.commits.length === 3, auditOk = audit.length === cases.length;
  console.log(`commits on main: ${repo.commits.length} (expected 3: p1, p4, p5; p6 rate-limited) · audit entries: ${audit.length} (expected ${cases.length})`);
  const fail = passed !== cases.length || !commitsOk || !auditOk;
  console.log(`SUMMARY: ${fail ? "FAIL" : "PASS"} (${passed}/${cases.length} cases matched expected verdicts${commitsOk ? "" : "; commit count wrong"}${auditOk ? "" : "; audit count wrong"})`);
  if (fail) process.exit(1);
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) runDemo();
