// Worked example: static guard for the professor's rule "no Supabase service-role, secret or admin key".
// Scans EVERY tracked or untracked-but-not-ignored text file (any extension, incl. .env*, .cjs, .jsx, .html,
// extensionless) for privileged-key NAMES, VALUES (sb_secret_..., legacy JWTs whose role is service_role) and
// admin-API calls. Hardened after Vera's Step 11 review (finding 1).
//
// Allowed mentions:
//   * the preserved Step 10 evidence and the decision log that annotates it (exact files below);
//   * prose lines in .md/.txt files that STATE the prohibition ("no ...", "never ...") - and only if the
//     line does NOT also use a key (assignment, process.env, import.meta.env, createClient, apikey header).
//     Code, config and env files get no exemption at all (Vera re-check, item 1).
// Key VALUES and admin-API calls are never excused.
//
// Run from repo root: node knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs
//   --self-test   runs the planted negative fixtures (each must be flagged) and positive ones (must pass)
import { execSync } from "node:child_process";
import fs from "node:fs";

const EVIDENCE = new Set(["docs/step-10-interviews.md", "docs/decisions.md"]);
const SELF = "knowledge/supabase-auth-engineer/examples/no-privileged-keys-scan.mjs";
// Literal pieces are split so this file never contains the patterns it hunts for as plain text.
const SR = "service" + "_role", SB_SECRET = "sb" + "_secret_";

const RULES = [
  { what: "privileged key env name", re: /\b[A-Z_]*SERVICE_ROLE[A-Z_]*\b|\bSUPABASE_SECRET(_KEY)?\b/, excusable: true },
  { what: "renamed public key name", re: /\bVITE_SUPABASE_[A-Z_]+\b|\b[A-Z_]*SUPABASE_ANON_KEY\b/, excusable: true },
  { what: "secret key value", re: new RegExp(SB_SECRET + "[A-Za-z0-9_-]{8,}"), excusable: false },
  { what: "legacy service_role JWT", re: /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]*/g, excusable: false, jwtRole: true },
  { what: "admin API call", re: /auth\.admin\.[a-zA-Z]+\s*\(/, excusable: false },
  { what: "service_role used with a client", re: new RegExp("createClient\\([^)]*" + SR, "i"), excusable: false },
];
const STATES_RULE = /\b(no|never|not|without|refus\w*|forbid\w*|remov\w*|supersed\w*|reject\w*|must not|don't|isn't)\b/i;
const USES_KEY = /=\s*['"`]|process\.env|import\.meta\.env|createClient|apikey\s*:|authorization\s*:|\bconst\b|\blet\b|\bvar\b|export\s+[A-Z_]+=|^[A-Z_]+=/i;

function jwtRoleIsServiceRole(payload) {
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).role === SR; } catch { return false; }
}

export function scanText(file, text) {
  const hits = [];
  const prose = /\.(md|txt)$/i.test(file);
  text.split("\n").forEach((line, i) => {
    for (const r of RULES) {
      if (r.jwtRole) {                                   // check EVERY token on the line (Vera re-check, item 2)
        if (![...line.matchAll(r.re)].some(m => jwtRoleIsServiceRole(m[1]))) continue;
      } else if (!r.re.test(line)) continue;
      if (r.excusable && prose && STATES_RULE.test(line) && !USES_KEY.test(line)) continue;
      hits.push(`${file}:${i + 1}: ${r.what}: ${line.trim().slice(0, 110)}`);
    }
  });
  return hits;
}

function isText(buf) { return !buf.subarray(0, 8000).includes(0); }

function selfTest() {
  const fakeJwt = (role) => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".c2ln";
  const mustFlag = [
    ["a.js", "const k = process.env.SUPABASE_" + "SECRET_KEY // not for prod"],
    ["b.cjs", "const key = process.env.SUPABASE_" + "SERVICE_ROLE_KEY;"],
    [".env.production", "SUPABASE_" + "SERVICE_ROLE_KEY=whatever"],
    ["c.html", "<script>const s = '" + SB_SECRET + "abcdefgh1234'</script>"],
    ["d.ts", "createClient(url, '" + fakeJwt(SR) + "')"],
    ["e.ts", "await supabase.auth.admin.updateUserById(id, {})"],
    ["f.md", "Set VITE_SUPABASE_" + "ANON_KEY in Netlify build scope"],
    ["g.jsx", "never mind: const k = import.meta.env.VITE_SUPABASE_" + "URL"],
    ["h.yml", "SUPABASE_" + "SERVICE_ROLE_KEY: x  # not used"],
    ["i.ts", "Netlify.env.get('SUPABASE_" + "SECRET_KEY') // never in prod"],
    ["j.ts", "const a = '" + fakeJwt("anon") + "', b = '" + fakeJwt(SR) + "'"],
  ];
  const mustPass = [
    ["ok1.md", "There is no Supabase service-role, secret or admin key, and no SUPABASE_" + "SECRET_KEY variable."],
    ["ok2.ts", "createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY)"],
    ["ok3.ts", "const anon = '" + fakeJwt("anon") + "'"],
  ];
  let fail = 0;
  for (const [f, t] of mustFlag) { const h = scanText(f, t); if (!h.length) fail++; console.log(`${h.length ? "ok  " : "FAIL"} flags   ${f}`); }
  for (const [f, t] of mustPass) { const h = scanText(f, t); if (h.length) fail++; console.log(`${h.length ? "FAIL" : "ok  "} passes  ${f}`); }
  console.log(fail ? `SELF-TEST FAIL: ${fail}` : `SELF-TEST PASS: ${mustFlag.length} planted violations flagged, ${mustPass.length} allowed lines passed`);
  return fail;
}

if (process.argv.includes("--self-test")) process.exit(selfTest() ? 1 : 0);

const files = execSync("git ls-files -co --exclude-standard", { encoding: "utf8" }).split("\n").filter(Boolean)
  .filter(f => !EVIDENCE.has(f) && f !== SELF && fs.existsSync(f) && fs.statSync(f).isFile());
const hits = [];
let scanned = 0;
for (const f of files) {
  const buf = fs.readFileSync(f);
  if (!isText(buf)) continue;
  scanned++;
  hits.push(...scanText(f, buf.toString("utf8")));
}
console.log(hits.length ? `FAIL: ${hits.length} finding(s)\n` + hits.join("\n")
                        : `PASS: ${scanned} text files scanned (all extensions), no privileged Supabase key names, values, service_role JWTs or admin calls outside the preserved evidence`);
process.exit(hits.length ? 1 : 0);
