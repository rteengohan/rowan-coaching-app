// Worked example: bind approval to a diff hash and enforce the path allowlist (fictional proposal).
// Run: node knowledge/agent-console-engineer/examples/approval-guard.mjs
import crypto from "node:crypto";
const ALLOW = [/^src\//, /^public\//, /^docs\//, /^tests?\//];
const HUMAN_ONLY = [/^netlify\.toml$/, /auth/i, /payment/i, /rls|policy|migrations?\//i, /^\.github\//];
const DENY = [/(^|\/)\.env/, /secret|private[-_]?key|\.pem$/i, /^private\//, /^brief/i];
export const diffHash = files => crypto.createHash("sha256").update(JSON.stringify(files.map(f => [f.path, f.action, f.content]))).digest("hex");
export function checkPaths(files) {
  return files.map(f => DENY.some(r => r.test(f.path)) ? [f.path, "DENY"]
    : HUMAN_ONLY.some(r => r.test(f.path)) ? [f.path, "NEEDS HUMAN DEVELOPER"]
    : ALLOW.some(r => r.test(f.path)) ? [f.path, "ok"] : [f.path, "DENY (not in allowlist)"]);
}
const proposal = [{ path: "src/today/AskRowanButton.tsx", action: "update", content: "/* bigger button */" },
                  { path: "docs/decisions.md", action: "update", content: "D21 ..." }];
const approved = { hash: diffHash(proposal), by: "coach", gate: "preview" };
console.log("paths:", JSON.stringify(checkPaths(proposal)));
console.log("approval valid for unchanged diff:", approved.hash === diffHash(proposal));
proposal[0].content = "/* bigger button + sneaky change */";
console.log("approval valid after diff changed:", approved.hash === diffHash(proposal), "→ re-approval required");
console.log("risky proposal:", JSON.stringify(checkPaths([{ path: ".env.production" }, { path: "src/auth/session.ts" }, { path: "netlify.toml" }, { path: "scripts/x.sh" }])));
