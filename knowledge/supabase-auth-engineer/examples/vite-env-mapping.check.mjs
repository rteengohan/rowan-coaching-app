// Offline check of the planned browserSupabaseDefines() used by vite.config.ts (see vite-env-mapping.md).
// Run: node knowledge/supabase-auth-engineer/examples/vite-env-mapping.check.mjs
import { assertPublishableKey } from "./verify-super-admin.mjs";

export function browserSupabaseDefines(env) {
  const url = env.SUPABASE_URL, key = env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !/^https:\/\//.test(url)) throw new Error("build: SUPABASE_URL missing or not https");
  assertPublishableKey(key);
  return {                                          // exactly two names, nothing else reaches the bundle
    "import.meta.env.SUPABASE_URL": JSON.stringify(url),
    "import.meta.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
  };
}

const ok = { SUPABASE_URL: "https://demo-project.example.com", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_FICTIONAL",
             GITHUB_TOKEN: "fictional-not-a-token", ANTHROPIC_API_KEY: "fictional-not-a-key" };
const cases = [
  ["two names mapped, other env ignored", () => Object.keys(browserSupabaseDefines(ok)).join(","), "import.meta.env.SUPABASE_URL,import.meta.env.SUPABASE_PUBLISHABLE_KEY"],
  ["secret key fails the build", () => browserSupabaseDefines({ ...ok, SUPABASE_PUBLISHABLE_KEY: ["sb", "secret", "FICTIONAL_TEST_VALUE"].join("_") }), "throws"],
  ["missing key fails the build", () => browserSupabaseDefines({ SUPABASE_URL: ok.SUPABASE_URL }), "throws"],
  ["http URL fails the build", () => browserSupabaseDefines({ ...ok, SUPABASE_URL: "http://demo.example.com" }), "throws"],
];
let fail = 0;
for (const [name, fn, want] of cases) {
  let got; try { got = fn(); } catch { got = "throws"; }
  const pass = got === want; if (!pass) fail++;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${pass ? "" : ` (got ${got})`}`);
}
console.log(fail ? `${fail} FAILED` : `PASS: ${cases.length} checks`);
process.exit(fail ? 1 : 0);
