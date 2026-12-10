// Worked example: the check every Agents / chat / Approve Netlify function runs first (Step 11).
// Validates the caller's OWN access token with Supabase Auth, then reads the caller's OWN profile
// under RLS. Uses only SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY. No service-role/secret/admin key.
// Run: node knowledge/supabase-auth-engineer/examples/verify-super-admin.mjs   (offline: fetch is stubbed)

import { pathToFileURL } from "node:url";

/** Refuse to run with anything that looks like a privileged key. */
export function assertPublishableKey(key) {
  if (typeof key !== "string" || key.length === 0) throw new Error("config: SUPABASE_PUBLISHABLE_KEY missing");
  if (key.startsWith("sb_secret_")) throw new Error("config: a secret key was supplied; this project never uses one");
  if (key.startsWith("eyJ")) {                       // legacy JWT-style key: inspect its role claim
    let role = "";
    try { role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role; } catch { /* unreadable */ }
    if (role !== "anon") throw new Error("config: legacy key is not the anon/publishable kind; refusing");
  }
  return true;
}

/**
 * @returns {Promise<{ok:true,userId:string}|{ok:false,status:number,reason:string}>}
 */
export async function requireSuperAdmin(req, { supabaseUrl, publishableKey, fetchImpl = fetch }) {
  if (!supabaseUrl) return { ok: false, status: 500, reason: "config: SUPABASE_URL missing" };
  try { assertPublishableKey(publishableKey); } catch (e) { return { ok: false, status: 500, reason: e.message }; }

  const auth = req.headers.get("authorization") || "";
  const m = auth.match(/^Bearer ([A-Za-z0-9._~+/=-]+)$/);
  if (!m) return { ok: false, status: 401, reason: "no bearer token" };
  const headers = { apikey: publishableKey, authorization: `Bearer ${m[1]}` };

  // 1. Supabase Auth validates the token server-side (same call supabase.auth.getUser(token) makes).
  const u = await fetchImpl(`${supabaseUrl}/auth/v1/user`, { headers });
  if (u.status !== 200) return { ok: false, status: 401, reason: "token rejected by Supabase Auth" };
  const user = await u.json();
  if (!user?.id) return { ok: false, status: 401, reason: "no user in token" };

  // 2. Read the caller's own profile AS THE CALLER (RLS returns only their own row).
  const p = await fetchImpl(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=is_super_admin`, { headers });
  if (p.status !== 200) return { ok: false, status: 403, reason: "profile not readable" };
  const rows = await p.json();
  if (!Array.isArray(rows) || rows.length !== 1 || rows[0].is_super_admin !== true)
    return { ok: false, status: 403, reason: "not authorized" };
  return { ok: true, userId: user.id };
}

// ----------------------------------------------------------------------------- offline self-test
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
const URL_ = "https://demo-project.example.com";
const PUB = "sb_publishable_FICTIONAL_DEMO_ONLY";
const users = {                                    // token -> { user, profile }   (fictional)
  "tok-admin":  { id: "00000000-0000-4000-8000-00000000000c", is_super_admin: true },
  "tok-client": { id: "00000000-0000-4000-8000-00000000000a", is_super_admin: false },
  "tok-noprof": { id: "00000000-0000-4000-8000-0000000000ff", is_super_admin: null },
};
const seen = [];
const fakeFetch = async (url, { headers }) => {
  seen.push({ url, apikey: headers.apikey });
  const tok = headers.authorization.slice(7);
  const rec = users[tok];
  const res = (status, body) => ({ status, json: async () => body });
  if (url.endsWith("/auth/v1/user")) return rec ? res(200, { id: rec.id }) : res(401, { msg: "invalid JWT" });
  if (url.includes("/rest/v1/profiles")) {
    if (!rec || !url.includes(rec.id)) return res(200, []);  // RLS: only own row
    return res(200, rec.is_super_admin === null ? [] : [{ is_super_admin: rec.is_super_admin }]);
  }
  return res(404, {});
};
const req = h => ({ headers: new Map(Object.entries(h)) });
const fakeLegacy = (role) => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role })).toString("base64url") + ".sig";
const cases = [
  ["no Authorization header",          req({}),                                   {}, 401],
  ["malformed header",                  req({ authorization: "Token abc" }),       {}, 401],
  ["token rejected by Auth",            req({ authorization: "Bearer tok-bad" }),  {}, 401],
  ["signed-in client",                  req({ authorization: "Bearer tok-client" }), {}, 403],
  ["user without a profile row",        req({ authorization: "Bearer tok-noprof" }), {}, 403],
  ["super admin",                       req({ authorization: "Bearer tok-admin" }),  {}, 200],
  ["secret key configured",             req({ authorization: "Bearer tok-admin" }),  { publishableKey: ["sb", "secret", "FICTIONAL_TEST_VALUE"].join("_") }, 500],
  ["legacy service-role-style key",     req({ authorization: "Bearer tok-admin" }),  { publishableKey: fakeLegacy("service_role") }, 500],
  ["legacy anon-style key accepted",    req({ authorization: "Bearer tok-admin" }),  { publishableKey: fakeLegacy("anon") }, 200],
  ["SUPABASE_URL missing",              req({ authorization: "Bearer tok-admin" }),  { supabaseUrl: "" }, 500],
];
let fail = 0;
for (const [name, r, over, want] of cases) {
  const out = await requireSuperAdmin(r, { supabaseUrl: URL_, publishableKey: PUB, fetchImpl: fakeFetch, ...over });
  const got = out.ok ? 200 : out.status;
  if (got !== want) fail++;
  console.log(`${got === want ? "ok  " : "FAIL"} ${name.padEnd(32)} -> ${got}${out.ok ? "" : " (" + out.reason + ")"}`);
}
const leaked = seen.filter(s => s.apikey !== PUB && !String(s.apikey).startsWith("eyJ"));
console.log(leaked.length ? `FAIL: a non-publishable apikey was sent ${leaked.length} time(s)` : "ok   every Supabase request used the publishable key plus the user's own token");
if (leaked.length) fail++;
console.log(fail ? `\n${fail} FAILED` : `\nPASS: ${cases.length + 1} checks`);
process.exit(fail ? 1 : 0);
}
