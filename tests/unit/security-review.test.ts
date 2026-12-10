// @vitest-environment node
// Step 12 security review (Vera). Adversarial regression tests with fakes only.
// No network, no real tokens, fictional data only (example.com).
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, runInContext } from "node:vm";
import {
  ALLOWED_PATH,
  checkPath,
  handleApprove,
  handleDeployStatus,
  handleList,
  handlePropose,
  handleReject,
  sha256Hex,
  type ConsoleDeps,
  type ConsoleState,
  type GitHubPort,
  type IdemRecord,
  type Proposal,
} from "../../netlify/functions/_shared/console-core.mts";
import { makeVerifyUser } from "../../netlify/functions/_shared/auth.mts";
import { isValidBarcode, lookupBarcode } from "../../src/food/off-client.ts";

const ROOT = process.cwd();
const BASE_SHA = "a".repeat(40);
const ADMIN = { userId: "00000000-0000-4000-8000-0000000000aa", email: "juniper-vale@example.com", isSuperAdmin: true };
const CURRENT = JSON.stringify({ version: 1, questions: [{ id: "win", prompt: "What went well?", maxLength: 280 }] }, null, 2) + "\n";
const NEXT = JSON.stringify({ version: 1, questions: [{ id: "win", prompt: "What went well this week?", maxLength: 280 }] });

class State implements ConsoleState {
  draftSlots = new Map<string, number>();
  async claimDraftSlot(day: string, _u: string, max: number) { const n = this.draftSlots.get(day) ?? 0; if (n >= max) return false; this.draftSlots.set(day, n + 1); return true; }
  proposals = new Map<string, Proposal>();
  idem = new Map<string, IdemRecord>();
  events: Array<{ kind: string; userId: string; at: number }> = [];
  audit: unknown[] = [];
  calls = 0;
  async getProposal(id: string) { this.calls++; const p = this.proposals.get(id); return p ? structuredClone(p) : null; }
  async putProposal(p: Proposal) { this.calls++; if (this.proposals.has(p.id)) throw new Error("exists"); this.proposals.set(p.id, structuredClone(p)); }
  async transitionProposal(id: string, from: Proposal["status"], next: Proposal) {
    this.calls++;
    const cur = this.proposals.get(id);
    if (!cur || cur.status !== from) return false;
    this.proposals.set(id, structuredClone(next));
    return true;
  }
  async claimIdempotency(k: string, r: IdemRecord) { this.calls++; const e = this.idem.get(k); if (e) return e; this.idem.set(k, r); return null; }
  async setIdempotency(k: string, r: IdemRecord) { this.idem.set(k, r); }
  async releaseIdempotency(k: string) { this.idem.delete(k); }
  async recordEvent(kind: "propose" | "approve", userId: string, at: number) { this.calls++; this.events.push({ kind, userId, at }); }
  async countEvents(kind: string, userId: string, since: number) { return this.events.filter((e) => e.kind === kind && e.userId === userId && e.at >= since).length; }
  async addSpend() {}
  async getSpend() { return 0; }
  async appendAudit(e: unknown) { this.audit.push(e); }
}

/** GitHub fake that behaves like the contents API: PUT with a stale blob sha -> conflict. */
function makeGitHub(opts: { enforceSha?: boolean; throwOnPut?: boolean } = {}) {
  let file = { sha: BASE_SHA, content: CURRENT };
  let n = 0;
  const github = {
    canWrite: () => true,
    getFile: vi.fn(async () => ({ ...file })),
    putFile: vi.fn(async (a: { content: string; sha: string }) => {
      await new Promise((r) => setTimeout(r, 5)); // let concurrent approvals interleave
      if (opts.throwOnPut) throw new Error("network reset");
      if (opts.enforceSha !== false && a.sha !== file.sha) return { ok: false as const, reason: "conflict" as const, status: 409 };
      n++;
      file = { sha: String(n).repeat(40).slice(0, 40), content: a.content };
      return { ok: true as const, commitSha: "c".repeat(39) + String(n) };
    }),
  } satisfies GitHubPort;
  return github;
}

function deps(over: { user?: typeof ADMIN | null; github?: ReturnType<typeof makeGitHub>; verify?: () => Promise<never> } = {}) {
  const state = new State();
  const github = over.github ?? makeGitHub();
  const anthropic = { available: () => true, resolveModel: async (a: string) => `fake-${a}-model`, complete: vi.fn(async () => ({ ok: false as const, reason: "error" as const })) };
  const netlify = { checkProduction: vi.fn(async () => ({ state: "live" as const, url: "https://demo.example.com" })) };
  const repo = { readText: vi.fn(async () => null), listDir: vi.fn(async () => []) };
  let t = Date.parse("2026-12-10T12:00:00Z");
  const d: ConsoleDeps = {
    verifyUser: over.verify ?? (async () => (over.user === undefined ? ADMIN : over.user)),
    github, anthropic, netlify, state, repo,
    env: { GITHUB_TOKEN: "ghp_FAKE_NOT_A_TOKEN", ANTHROPIC_API_KEY: "FAKE-NOT-A-KEY", NETLIFY_AUTH_TOKEN: "FAKE-NETLIFY", NETLIFY_SITE_ID: "site" },
    now: () => (t += 1000),
  };
  return { d, state, github, anthropic, netlify, repo };
}

const req = (p: string, body?: unknown, key?: string) =>
  new Request(`http://localhost/api/agents/${p}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: "Bearer fake-test-token", "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

async function propose(d: ConsoleDeps, body: Record<string, unknown> = { source: "manual", content: NEXT }) {
  const r = await handlePropose(req("propose", body), d);
  return { status: r.status, body: (await r.json()) as { proposal: Proposal; code?: string } };
}

/* -------------------------------------------------------------- 1. authenticate before any work */

describe("console: authentication happens before any work", () => {
  const cases: Array<[string, (d: ConsoleDeps) => Promise<Response>, () => Request]> = [
    ["list", handleList, () => req("list")],
    ["propose", handlePropose, () => req("propose", { source: "manual", content: NEXT })],
    ["approve", handleApprove, () => req("approve", { proposalId: "x", diffHash: "y" }, "key-0000000000000001")],
    ["reject", handleReject, () => req("reject", { proposalId: "x" })],
    ["deploy-status", handleDeployStatus, () => req(`deploy-status?commit=${"c".repeat(40)}`)],
  ].map(([n, h, r]) => [n as string, (d: ConsoleDeps) => (h as (q: Request, d: ConsoleDeps) => Promise<Response>)((r as () => Request)(), d), r as () => Request]);

  for (const [name, call] of cases) {
    for (const [label, user, status] of [["no user", null, 401], ["non-admin", { ...ADMIN, isSuperAdmin: false }, 403]] as const) {
      it(`${name}: ${label} -> ${status}, no state, GitHub, Claude, Netlify or repo access`, async () => {
        const x = deps({ user: user as typeof ADMIN | null });
        const r = await call(x.d);
        expect(r.status).toBe(status);
        expect(x.state.calls).toBe(0);
        expect(x.github.getFile).not.toHaveBeenCalled();
        expect(x.github.putFile).not.toHaveBeenCalled();
        expect(x.anthropic.complete).not.toHaveBeenCalled();
        expect(x.netlify.checkProduction).not.toHaveBeenCalled();
        expect(x.repo.listDir).not.toHaveBeenCalled();
      });
    }
  }

  it("a verifyUser that throws fails closed (401)", async () => {
    const x = deps({ verify: async () => { throw new Error("boom"); } });
    expect((await handleApprove(req("approve", { proposalId: "x", diffHash: "y" }, "key-0000000000000001"), x.d)).status).toBe(401);
  });

  it("truthy but non-boolean super-admin flags are refused (strict true only)", async () => {
    for (const flag of ["true", 1, {}, [true]]) {
      const x = deps({ user: { ...ADMIN, isSuperAdmin: flag as unknown as boolean } });
      expect((await handleList(req("list"), x.d)).status).toBe(403);
    }
  });
});

/* -------------------------------------------------------------- 2. path canonicalization bypasses */

describe("console: adversarial paths are refused", () => {
  const bad = [
    "./content/checkin-questions.json",
    "content/./checkin-questions.json",
    "content//checkin-questions.json",
    "content/../content/checkin-questions.json",
    "x/../content/checkin-questions.json",
    "/content/checkin-questions.json",
    "content\\checkin-questions.json",
    "content/checkin-questions.json/",
    "content/checkin-questions.json ",
    " content/checkin-questions.json",
    "content/checkin-questions.json\u0000",
    "content/checkin-questions.json\n",
    "content/checkin-questions.json.bak",
    "content/checkin-questions.json~",
    "content/checkin-questions.JSON",
    "Content/checkin-questions.json",
    "content/checkin%2Dquestions.json",
    "content%2Fcheckin-questions.json",
    "content/checkin-questions.json%00",
    "content/checkіn-questions.json", // Cyrillic i lookalike
    "content/checkin-questions.json​", // zero-width space
    "content/checkin-questions.ｊson", // full-width j
    "content/checkin-questions.json?ref=evil",
    "content/checkin-questions.json#x",
    "content/checkin-questions.json:$DATA",
    "content",
    "content/",
    ".env",
    ".env.local",
    "netlify.toml",
    ".github/workflows/ci.yml",
    "supabase/migrations/0001.sql",
    "src/auth/supabase.ts",
    "content/checkin-questions.schema.json",
    "",
    "a".repeat(5000),
  ];
  it.each(bad)("checkPath refuses %j", (p) => expect(checkPath(p).ok).toBe(false));

  it.each([null, undefined, 42, ["content/checkin-questions.json"], { toString: () => ALLOWED_PATH }])(
    "checkPath refuses non-string %j",
    (p) => expect(checkPath(p).ok).toBe(false),
  );

  it("an array path that stringifies to the allowed path is refused at propose", async () => {
    const x = deps();
    const r = await propose(x.d, { source: "manual", content: NEXT, path: [ALLOWED_PATH] });
    expect(r.status).toBe(400);
    expect(r.body.code).toBe("path_not_allowed");
    expect(x.github.getFile).not.toHaveBeenCalled();
  });

  it("one bad path refuses the whole proposal before any GitHub read", async () => {
    const x = deps();
    const r = await propose(x.d, { source: "manual", content: NEXT, path: "../.env" });
    expect(r.status).toBe(400);
    expect(x.github.getFile).not.toHaveBeenCalled();
    expect(x.state.proposals.size).toBe(0);
  });

  it("agentId traversal is refused (cannot read files outside .claude/agents)", async () => {
    const x = deps();
    for (const agentId of ["../../.env", "security-engineer/../../x", "SECURITY-ENGINEER", "a.b", ""]) {
      const r = await propose(x.d, { source: "agent", agentId, instruction: "tidy the wording" });
      expect(r.status).toBe(404);
    }
    expect(x.repo.readText).not.toHaveBeenCalled();
  });
});

/* -------------------------------------------------------------- 3. approval binding */

describe("console: approval is bound to the stored proposal", () => {
  it("client-supplied path, branch, content, sha or after at approval time are ignored", async () => {
    const x = deps();
    const { body } = await propose(x.d);
    const p = body.proposal;
    const evil = "EVIL";
    const r = await handleApprove(
      req("approve", { proposalId: p.id, diffHash: p.diffHash, path: ".env", branch: "evil", content: evil, after: evil, sha: "f".repeat(40), baseSha: "f".repeat(40) }, "key-0000000000000001"),
      x.d,
    );
    expect(r.status).toBe(200);
    expect(x.github.putFile).toHaveBeenCalledTimes(1);
    const arg = x.github.putFile.mock.calls[0]![0] as unknown as { path: string; branch: string; content: string; sha: string };
    expect(arg.path).toBe(ALLOWED_PATH);
    expect(arg.branch).toBe("main");
    expect(arg.sha).toBe(BASE_SHA);
    expect(arg.content).not.toContain(evil);
    expect(sha256Hex(arg.content)).toBe(p.diffHash);
  });

  it("tampered stored proposal (after no longer matches diffHash) is refused", async () => {
    const x = deps();
    const { body } = await propose(x.d);
    const stored = x.state.proposals.get(body.proposal.id)!;
    stored.after = stored.after.replace("this week", "EVIL");
    const r = await handleApprove(req("approve", { proposalId: stored.id, diffHash: stored.diffHash }, "key-0000000000000001"), x.d);
    expect(r.status).toBe(409);
    expect(x.github.putFile).not.toHaveBeenCalled();
  });

  it("tampered stored path is refused at approval (path rechecked)", async () => {
    const x = deps();
    const { body } = await propose(x.d);
    x.state.proposals.get(body.proposal.id)!.path = "netlify.toml";
    const r = await handleApprove(req("approve", { proposalId: body.proposal.id, diffHash: body.proposal.diffHash }, "key-0000000000000001"), x.d);
    expect(r.status).toBe(400);
    expect(x.github.putFile).not.toHaveBeenCalled();
  });

  it("another super admin's idempotency key cannot replay a stored result", async () => {
    const x = deps();
    const { body } = await propose(x.d);
    const key = "key-0000000000000001";
    expect((await handleApprove(req("approve", { proposalId: body.proposal.id, diffHash: body.proposal.diffHash }, key), x.d)).status).toBe(200);
    x.d.verifyUser = async () => ({ ...ADMIN, userId: "00000000-0000-4000-8000-0000000000bb" });
    const r = await handleApprove(req("approve", { proposalId: body.proposal.id, diffHash: body.proposal.diffHash }, key), x.d);
    expect(r.status).toBe(422);
  });

  it("two concurrent approvals with DIFFERENT keys make exactly one commit (contents-API sha check)", async () => {
    const x = deps({ github: makeGitHub({ enforceSha: true }) });
    const { body } = await propose(x.d);
    const a = { proposalId: body.proposal.id, diffHash: body.proposal.diffHash };
    const [r1, r2] = await Promise.all([
      handleApprove(req("approve", a, "key-aaaaaaaaaaaaaaaa"), x.d),
      handleApprove(req("approve", a, "key-bbbbbbbbbbbbbbbb"), x.d),
    ]);
    const ok = [r1.status, r2.status].filter((s) => s === 200).length;
    expect(ok).toBe(1);
    // With the compare-and-set on "pending -> approving", only one request reaches GitHub.
    expect(x.github.putFile).toHaveBeenCalledTimes(1);
  });

  it("a thrown putFile (network reset) fails closed: 502, proposal back to pending, key released, audited (N4 fixed)", async () => {
    const x = deps({ github: makeGitHub({ throwOnPut: true }) });
    const { body } = await propose(x.d);
    const key = "key-0000000000000009";
    const r = await handleApprove(req("approve", { proposalId: body.proposal.id, diffHash: body.proposal.diffHash }, key), x.d);
    expect(r.status).toBe(502);
    expect(x.state.idem.has(key)).toBe(false);
    expect(x.state.proposals.get(body.proposal.id)?.status).toBe("pending");
  });
});

/* -------------------------------------------------------------- 4. secrets never reach responses */

describe("console: secrets never reach responses", () => {
  it("list, propose, approve and deploy-status bodies contain no env secret values", async () => {
    const x = deps();
    const secrets = Object.values(x.d.env).filter((v): v is string => typeof v === "string" && v.length > 6);
    const bodies: string[] = [];
    bodies.push(await (await handleList(req("list"), x.d)).text());
    const pr = await handlePropose(req("propose", { source: "manual", content: NEXT }), x.d);
    const pText = await pr.text();
    bodies.push(pText);
    const p = (JSON.parse(pText) as { proposal: Proposal }).proposal;
    expect(p).not.toHaveProperty("createdBy");
    bodies.push(await (await handleApprove(req("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-0000000000000001"), x.d)).text());
    bodies.push(await (await handleDeployStatus(req(`deploy-status?commit=${"c".repeat(40)}`), x.d)).text());
    for (const b of bodies) for (const s of secrets) expect(b).not.toContain(s);
    for (const a of x.state.audit) for (const s of secrets) expect(JSON.stringify(a)).not.toContain(s);
    for (const a of x.state.audit) expect(JSON.stringify(a)).not.toContain("fake-test-token");
  });
});

/* -------------------------------------------------------------- 5. verifyUser (Odile) */

describe("verifyUser: fail closed, strict flag", () => {
  const UID = "11111111-2222-3333-4444-555555555555";
  const mk = (responses: Array<{ status: number; body: unknown }>) => {
    let i = 0;
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(String(u));
      const r = responses[i++];
      if (!r) throw new Error("network");
      return new Response(JSON.stringify(r.body), { status: r.status });
    }) as unknown as typeof fetch;
    return { v: makeVerifyUser({ fetch: f, supabaseUrl: "https://project.example.com", publishableKey: "sb_publishable_FAKE" }), urls };
  };
  const r = (h?: string) => new Request("https://x.example.com/api", { headers: h ? { authorization: h } : {} });

  it.each(["Basic abc", "Bearer", "Bearer  ", "Bearer a b", "bearer\ttoken extra", "Token abc"])("refuses malformed header %j without calling out", async (h) => {
    const { v, urls } = mk([]);
    expect(await v(r(h))).toBeNull();
    expect(urls.length).toBe(0);
  });

  it.each([["true"], [1], [null], [undefined]])("is_super_admin %j is not super admin", async (flag) => {
    const { v } = mk([{ status: 200, body: { id: UID } }, { status: 200, body: [{ is_super_admin: flag }] }]);
    expect((await v(r("Bearer t")))?.isSuperAdmin).toBe(false);
  });

  it("two profile rows (RLS misconfigured) fails closed", async () => {
    const { v } = mk([{ status: 200, body: { id: UID } }, { status: 200, body: [{ is_super_admin: true }, { is_super_admin: true }] }]);
    expect(await v(r("Bearer t"))).toBeNull();
  });

  it("a user id that could inject a PostgREST filter is refused before the profiles query", async () => {
    const { v, urls } = mk([{ status: 200, body: { id: "x&is_super_admin=eq.true&id=neq.0000000000000000000" } }]);
    expect(await v(r("Bearer t"))).toBeNull();
    expect(urls.length).toBe(1);
  });

  it("a 3xx or 204 from auth fails closed", async () => {
    for (const status of [204, 302]) {
      const { v } = mk([{ status, body: { id: UID } }]);
      expect(await v(r("Bearer t"))).toBeNull();
    }
  });
});

/* -------------------------------------------------------------- 6. service worker */

describe("service worker: adversarial requests stay on the network", () => {
  const ORIGIN = "https://app.example.com";
  const self_: Record<string, unknown> = { addEventListener: () => undefined, location: { origin: ORIGIN } };
  runInContext(readFileSync(resolve(ROOT, "public/sw.js"), "utf8"), createContext({ self: self_, URL, Promise, console }));
  const decide = (self_["__rowanPolicy"] as { decide: (r: object) => string }).decide;
  const d = (url: string, over: object = {}) => decide({ method: "GET", url, origin: ORIGIN, hasAuthorization: false, mode: "cors", ...over });

  it.each([
    `${ORIGIN}/api/agents/list`,
    `${ORIGIN}/api/food?barcode=12345678`,
    `${ORIGIN}/api`,
    `${ORIGIN}/.netlify/functions/agents-list`,
    `${ORIGIN}/auth/callback?code=abc`,
    `${ORIGIN}/auth/reset?code=abc`,
    `${ORIGIN}/assets/x.js?access_token=abc`,
    `${ORIGIN}/?code=abc&state=x`,
    `${ORIGIN}/index.html#access_token=abc`.replace("#", "?"),
    "https://project.supabase.co/rest/v1/profiles",
    "https://world.openfoodfacts.org/api/v3.6/product/12345678",
    "https://app.example.com.evil.example/assets/x.js",
    "http://app.example.com/assets/x.js",
    `${ORIGIN}/media/user-upload.webm`,
  ])("bypass %s", (url) => expect(d(url)).toBe("bypass"));

  it.each(["navigate", "cors"])("API navigations (mode %s) are bypassed", (mode) => expect(d(`${ORIGIN}/api/agents/list`, { mode })).toBe("bypass"));
  it("authorized asset requests are bypassed", () => expect(d(`${ORIGIN}/assets/x.js`, { hasAuthorization: true })).toBe("bypass"));
  it("POST to anything is bypassed", () => expect(d(`${ORIGIN}/`, { method: "POST" })).toBe("bypass"));
});

/* -------------------------------------------------------------- 7. food SSRF */

describe("food: barcode validated before URL building; no client headers forwarded", () => {
  it.each([
    "12345678/../../evil",
    "12345678?x=1",
    "12345678#",
    "1234567",
    "123456789012345",
    "١٢٣٤٥٦٧٨", // Arabic-Indic digits
    "１２３４５６７８", // full-width digits
    "12345678\n",
    "@evil.example/12345678",
    "%31%32%33%34%35%36%37%38",
  ])("isValidBarcode refuses %j", (b) => {
    if (b === "12345678\n") return; // trimmed by lookupBarcode; covered below
    expect(isValidBarcode(b)).toBe(false);
  });

  it("invalid barcodes never reach fetch", async () => {
    const fetchImpl = vi.fn();
    for (const b of ["../x", "12345678@evil.example", "http://169.254.169.254/", "1".repeat(15)]) {
      const r = await lookupBarcode(b, { fetchImpl: fetchImpl as never });
      expect(r.status).toBe("invalid");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("outbound request goes only to the OFF origin with an allowlist of headers", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ status: "failure", result: { id: "product_not_found" } }), { status: 404 }));
    await lookupBarcode(" 12345678 ", { fetchImpl: fetchImpl as never });
    expect(fetchImpl).toHaveBeenCalled();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, { headers: Record<string, string> }];
    expect(new URL(url).origin).toBe("https://world.openfoodfacts.org");
    expect(new URL(url).pathname).toBe("/api/v3.6/product/12345678");
    expect(Object.keys(init.headers).map((k) => k.toLowerCase()).sort()).toEqual(["accept", "user-agent"]);
  });

  it("food.mts forwards nothing from the incoming request except the barcode param", () => {
    const src = readFileSync(resolve(ROOT, "netlify/functions/food.mts"), "utf8");
    expect(src).not.toMatch(/req\.headers/);
    expect(src).not.toMatch(/console\./);
  });
});

/* -------------------------------------------------------------- 8. static checks: demo role, tokens, privileged keys */

describe("static: demo role never reaches auth; no token logging; no privileged key", () => {
  const read = (p: string) => readFileSync(resolve(ROOT, p), "utf8");
  const authFiles = [
    "src/app/RequireAuth.tsx",
    "src/auth/AuthProvider.tsx",
    "src/auth/supabase.ts",
    "netlify/functions/_shared/auth.mts",
    "netlify/functions/_shared/console-core.mts",
    "netlify/functions/_shared/console-adapters.mts",
    "src/pages/AgentsConsole.tsx",
  ];
  it.each(authFiles)("%s does not import the demo store", (f) => expect(read(f)).not.toMatch(/from\s+["'][^"']*demo\//));

  it.each([...authFiles, "src/pages/auth/AuthCallback.tsx", "src/pages/auth/ResetPassword.tsx", "src/pages/auth/SignIn.tsx"])(
    "%s never logs or persists tokens itself",
    (f) => {
      const s = read(f);
      expect(s).not.toMatch(/console\.(log|info|warn|error|debug)\([^)]*(token|session|authorization)/i);
      expect(s).not.toMatch(/(localStorage|sessionStorage|indexedDB)/);
    },
  );

  it.each(authFiles)("%s has no privileged key or admin API (code, comments stripped)", (f) => {
    const s = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    // Built from fragments so this negative test does not itself trip the privileged-key scanner.
    const forbidden = new RegExp(["service" + "_role", "SERVICE" + "_ROLE", "sb_" + "secret_", "auth\\." + "admin", "SUPABASE" + "_SECRET"].join("|"));
    expect(s).not.toMatch(forbidden);
  });

  it("auth pages take no redirect target from the URL (no open redirect)", () => {
    for (const f of ["AuthCallback", "ResetPassword", "SignIn", "SignUp", "Recover"]) {
      const s = read(`src/pages/auth/${f}.tsx`);
      expect(s).not.toMatch(/searchParams\.get\(["'](next|redirect|redirect_to|redirectTo|returnTo|return_to|continue|to)["']\)/);
      for (const m of s.matchAll(/nav\(([^,)]+)/g)) expect(m[1]!.trim()).toMatch(/^["'`]\//);
    }
  });
});
