// Worked example: scan tracked files for secrets and personal data patterns. Run from repo root:
//   node knowledge/security-engineer/examples/secret-scan.mjs
import { execSync } from "node:child_process"; import fs from "node:fs";
const files = execSync("git ls-files -co --exclude-standard", { encoding: "utf8" }).split("\n").filter(Boolean);
const rules = [
  ["Stripe live key", /sk_live_[0-9a-zA-Z]{8,}/], ["Stripe test secret key", /sk_test_[0-9a-zA-Z]{16,}/],
  ["Stripe webhook secret (real-looking)", /whsec_[0-9a-zA-Z]{24,}/], ["GitHub token", /gh[pousr]_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{30,}/],
  ["Anthropic key", /sk-ant-[0-9A-Za-z_-]{20,}/], ["Private key block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Supabase service JWT", /eyJ[a-zA-Z0-9_-]{20,}\.eyJ[a-zA-Z0-9_-]{20,}\./],
  ["Supabase secret key (Step 11: none may exist)", new RegExp("sb" + "_secret_" + "[0-9A-Za-z_-]{8,}")],
  ["Personal email (non-reserved domain)", /[\w.+-]+@(?!example\.(?:com|org|net)\b|resend\.dev\b|openfoodfacts\.org\b|anthropic\.com\b)[\w-]+\.(?:com|net|org|edu|io)\b/],
];
let hits = 0;
for (const f of files) {
  if (!fs.existsSync(f) || fs.statSync(f).size > 2e6) continue;
  const lines = fs.readFileSync(f, "utf8").split("\n");
  lines.forEach((l, i) => { for (const [name, re] of rules) if (re.test(l)) { hits++; console.log(`${f}:${i + 1}: ${name}`); } });
}
console.log(hits ? `${hits} finding(s). Fix before committing.` : `clean: ${files.length} files scanned, no secrets or personal emails found`);
process.exit(hits ? 1 : 0);
