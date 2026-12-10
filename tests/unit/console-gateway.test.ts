// @vitest-environment node
// Real adapters with FAKE fetch only: Netlify AI Gateway origin rules, model routing, structured
// output, the public production stamp check, GitHub commit-path check and durable draft slots.
// No network, no real keys (every value below is an obvious fake).
import { describe, expect, it, vi } from "vitest";
import { gatewayBase, gatewayKey, makeAnthropic, makeGitHub, makeNetlify } from "../../netlify/functions/_shared/console-adapters.mts";
import { makeSupabaseConsoleState, StateUnavailableError } from "../../netlify/functions/_shared/console-state-supabase.mts";

const GW = "https://rowan-coaching-app.netlify.app/.netlify/ai/anthropic";
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

describe("gateway base URL: only a trusted Netlify HTTPS origin", () => {
  it.each([
    ["https://api.anthropic.com", null],
    ["http://rowan-coaching-app.netlify.app/x", null],
    ["https://evil.example.com/.netlify/ai", null],
    ["https://rowan-coaching-app.netlify.app.evil.example.com", null],
    ["https://user:pw@rowan-coaching-app.netlify.app/ai", null],
    ["https://rowan-coaching-app.netlify.app:8443/ai", null],
    ["https://rowan-coaching-app.netlify.app/ai?x=1", null],
    ["", null],
    [GW + "/", GW],
  ])("%j -> %j", (raw, want) => {
    expect(gatewayBase({ ANTHROPIC_BASE_URL: raw })).toBe(want);
  });

  it("prefers the gateway-issued key, never needs a manual setting", () => {
    expect(gatewayKey({ NETLIFY_AI_GATEWAY_KEY: "fake-gateway-key", ANTHROPIC_API_KEY: "fake-injected" })).toBe("fake-gateway-key");
    expect(gatewayKey({ ANTHROPIC_API_KEY: "fake-injected" })).toBe("fake-injected");
    expect(gatewayKey({})).toBeNull();
  });

  it("is unavailable (and never calls out) with a non-gateway base, even with a key", async () => {
    const f = vi.fn();
    const a = makeAnthropic({ ANTHROPIC_BASE_URL: "https://api.anthropic.com", ANTHROPIC_API_KEY: "fake-personal-key" }, f as unknown as typeof fetch);
    expect(a.available()).toBe(false);
    expect(await a.resolveModel("sonnet")).toBeNull();
    expect((await a.complete({ model: "m", system: "s", user: "u", schema: {}, maxTokens: 10 })).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("gateway calls", () => {
  const env = { ANTHROPIC_BASE_URL: GW, NETLIFY_AI_GATEWAY_KEY: "fake-gateway-key" };

  it("routes each agent family to the newest listed gateway model, caching the list", async () => {
    const f = vi.fn(async () =>
      json({ data: [
        { id: "family-sonnet-1", created_at: "2026-01-01T00:00:00Z" },
        { id: "family-sonnet-2", created_at: "2026-06-01T00:00:00Z" },
        { id: "family-haiku-1", created_at: "2026-02-01T00:00:00Z" },
        { id: "bad id with spaces", created_at: "2026-12-01T00:00:00Z" },
      ] }),
    );
    const a = makeAnthropic(env, f as unknown as typeof fetch);
    expect(await a.resolveModel("sonnet")).toBe("family-sonnet-2");
    expect(await a.resolveModel("haiku")).toBe("family-haiku-1");
    expect(await a.resolveModel("opus")).toBeNull();
    expect(await a.resolveModel("../x")).toBeNull();
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GW}/v1/models?limit=100`);
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("fake-gateway-key");
  });

  it("drafts through base + /v1/messages with forced tool output, bounded tokens, no redirects", async () => {
    const f = vi.fn(async () =>
      json({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "write_file", input: { version: 1, questions: [] } }], usage: { input_tokens: 100, output_tokens: 20 } }),
    );
    const a = makeAnthropic(env, f as unknown as typeof fetch);
    const r = await a.complete({ model: "family-sonnet-2", system: "sys", user: "u", schema: { type: "object" }, maxTokens: 1500 });
    expect(r).toEqual({ ok: true, text: '{"version":1,"questions":[]}', inputTokens: 100, outputTokens: 20 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GW}/v1/messages`);
    expect(init.redirect).toBe("error");
    const body = JSON.parse(String(init.body)) as { max_tokens: number; tool_choice: unknown; model: string };
    expect(body.max_tokens).toBe(1500);
    expect(body.model).toBe("family-sonnet-2");
    expect(body.tool_choice).toEqual({ type: "tool", name: "write_file" });
  });

  it("a gateway error or a missing tool call is a failure, not a draft", async () => {
    const a1 = makeAnthropic(env, (async () => json({ error: "x" }, 429)) as unknown as typeof fetch);
    expect((await a1.complete({ model: "m", system: "s", user: "u", schema: {}, maxTokens: 10 })).ok).toBe(false);
    const a2 = makeAnthropic(env, (async () => json({ content: [{ type: "text", text: "{}" }] })) as unknown as typeof fetch);
    expect((await a2.complete({ model: "m", system: "s", user: "u", schema: {}, maxTokens: 10 })).ok).toBe(false);
  });
});

describe("production deploy check (public stamp, fixed origin)", () => {
  const SHA = "a".repeat(40);
  const check = (impl: () => Promise<Response>) => {
    const f = vi.fn(impl);
    return { f, n: makeNetlify({}, f as unknown as typeof fetch) };
  };

  it("live only for the exact full SHA built in production; cache bypassed, no redirects", async () => {
    const { f, n } = check(async () => json({ commit: SHA, context: "production" }));
    expect(await n.checkProduction(SHA)).toMatchObject({ state: "live", servedCommit: SHA, url: "https://rowan-coaching-app.netlify.app" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/rowan-coaching-app\.netlify\.app\/version\.json\?cb=\d+$/);
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
  });

  it.each([
    ["an older stamp", { commit: "b".repeat(40), context: "production" }, "pending"],
    ["a non-production context", { commit: "a".repeat(40), context: "deploy-preview" }, "pending"],
    ["a prefix only", { commit: "a".repeat(7), context: "production" }, "pending"],
  ])("%s is pending, never live", async (_n, body, want) => {
    expect((await check(async () => json(body)).n.checkProduction(SHA)).state).toBe(want);
  });

  it("a timeout or HTTP error is unverified", async () => {
    expect((await check(async () => { throw new Error("timeout"); }).n.checkProduction(SHA)).state).toBe("unverified");
    expect((await check(async () => json({}, 503)).n.checkProduction(SHA)).state).toBe("unverified");
  });
});

describe("GitHub commit path verification", () => {
  it("refuses a success response that names a different path", async () => {
    const f = vi.fn(async () => json({ commit: { sha: "c".repeat(40) }, content: { path: "src/main.tsx" } }));
    const gh = makeGitHub({ GITHUB_TOKEN: "fake-token" }, f as unknown as typeof fetch);
    const r = await gh.putFile({ branch: "main", path: "content/checkin-questions.json", content: "{}", sha: "a".repeat(40), message: "m" });
    expect(r.ok).toBe(false);
    const [url] = f.mock.calls[0] as unknown as [string];
    expect(url).toBe("https://api.github.com/repos/rteengohan/rowan-coaching-app/contents/content/checkin-questions.json");
  });

  it("accepts the allowlisted path and a full commit SHA", async () => {
    const f = vi.fn(async () => json({ commit: { sha: "c".repeat(40) }, content: { path: "content/checkin-questions.json" } }));
    const gh = makeGitHub({ GITHUB_TOKEN: "fake-token" }, f as unknown as typeof fetch);
    expect(await gh.putFile({ branch: "main", path: "content/checkin-questions.json", content: "{}", sha: "a".repeat(40), message: "m" })).toEqual({ ok: true, commitSha: "c".repeat(40) });
  });
});

describe("durable draft slots (Supabase, fake PostgREST)", () => {
  function db() {
    const keys = new Set<string>();
    const f = vi.fn(async (_u: string, init?: RequestInit) => {
      const b = JSON.parse(String(init?.body)) as { key: string; state: string };
      if (keys.has(b.key)) return json({ code: "23505" }, 409);
      keys.add(b.key);
      return new Response(null, { status: 201 });
    });
    const mk = () => makeSupabaseConsoleState({ fetch: f as unknown as typeof fetch, url: "https://demo.example.com", publishableKey: "sb_publishable_FAKE", accessToken: "user-token" });
    return { keys, f, mk };
  }

  it("two slots per day across separate instances, stored as done (not deletable)", async () => {
    const { keys, f, mk } = db();
    const got = await Promise.all([1, 2, 3].map(() => mk().claimDraftSlot("2026-12-11", "u", 2)));
    expect(got.filter(Boolean)).toHaveLength(2);
    expect([...keys].sort()).toEqual(["draftslot-2026-12-11-1", "draftslot-2026-12-11-2"]);
    const body = JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as { state: string };
    expect(body.state).toBe("done");
    expect(await mk().claimDraftSlot("2026-12-12", "u", 2)).toBe(true); // a new day resets
  });

  it("fails closed when the store refuses", async () => {
    const s = makeSupabaseConsoleState({ fetch: (async () => json({}, 401)) as unknown as typeof fetch, url: "https://demo.example.com", publishableKey: "k", accessToken: "t" });
    await expect(s.claimDraftSlot("2026-12-11", "u", 2)).rejects.toBeInstanceOf(StateUnavailableError);
  });
});
