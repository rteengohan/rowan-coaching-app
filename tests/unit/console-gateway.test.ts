// @vitest-environment node
// Real adapters with FAKE fetch only: Netlify AI Gateway origin rules, model routing, structured
// output, the public production stamp check, GitHub commit-path check and durable draft slots.
// No network, no real keys (every value below is an obvious fake).
import { describe, expect, it, vi } from "vitest";
import { extractFile, familyModel, gatewayBase, gatewayKey, makeAnthropic, makeGitHub, makeNetlify } from "../../netlify/functions/_shared/console-adapters.mts";
import { makeSupabaseConsoleState, StateUnavailableError } from "../../netlify/functions/_shared/console-state-supabase.mts";

const GW = "https://gateway.netlify-ai.example.net/anthropic"; // stands in for the platform-injected gateway URL
const TRUSTED = { NETLIFY_AI_GATEWAY_URL: "https://gateway.netlify-ai.example.net", ANTHROPIC_BASE_URL: GW, NETLIFY_AI_GATEWAY_KEY: "fake-gateway-key" };
// Fictional model ids of the right shape; the real class defaults live in Netlify settings.
const MODELS = { ANTHROPIC_MODEL_SONNET: "claude-test-sonnet-x", ANTHROPIC_MODEL_HAIKU: "claude-test-haiku-x", ANTHROPIC_MODEL_OPUS: "claude-test-opus-x" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

describe("gateway trust: only the platform-injected gateway origin", () => {
  it.each([
    ["no injected gateway URL, even with a netlify.app base", { ANTHROPIC_BASE_URL: "https://rowan-coaching-app.netlify.app/x" }, null],
    ["an attacker-controlled *.netlify.app base", { NETLIFY_AI_GATEWAY_URL: TRUSTED.NETLIFY_AI_GATEWAY_URL, ANTHROPIC_BASE_URL: "https://evil-site.netlify.app/anthropic" }, null],
    ["the public Anthropic API", { NETLIFY_AI_GATEWAY_URL: TRUSTED.NETLIFY_AI_GATEWAY_URL, ANTHROPIC_BASE_URL: "https://api.anthropic.com" }, null],
    ["an http gateway", { NETLIFY_AI_GATEWAY_URL: "http://gateway.netlify-ai.example.net" }, null],
    ["credentials in the gateway URL", { NETLIFY_AI_GATEWAY_URL: "https://u:p@gateway.netlify-ai.example.net" }, null],
    ["a malformed Anthropic base", { NETLIFY_AI_GATEWAY_URL: TRUSTED.NETLIFY_AI_GATEWAY_URL, ANTHROPIC_BASE_URL: "not a url" }, null],
    ["the matching injected pair", TRUSTED, GW],
    ["the gateway URL alone", { NETLIFY_AI_GATEWAY_URL: "https://gateway.netlify-ai.example.net/" }, "https://gateway.netlify-ai.example.net"],
  ])("%s", (_n, env, want) => {
    expect(gatewayBase(env)).toBe(want);
  });

  it("uses only the gateway-issued key, never a personal ANTHROPIC_API_KEY", () => {
    expect(gatewayKey({ NETLIFY_AI_GATEWAY_KEY: "fake-gateway-key", ANTHROPIC_API_KEY: "fake-personal" })).toBe("fake-gateway-key");
    expect(gatewayKey({ ANTHROPIC_API_KEY: "fake-personal" })).toBeNull();
  });

  it("is unavailable and never calls out without the trusted gateway", async () => {
    const f = vi.fn();
    const a = makeAnthropic({ ANTHROPIC_BASE_URL: "https://api.anthropic.com", ANTHROPIC_API_KEY: "fake-personal-key", ...MODELS }, f as unknown as typeof fetch);
    expect(a.available()).toBe(false);
    expect(await a.resolveModel("sonnet")).toBeNull();
    expect((await a.complete({ model: "m", system: "s", user: "u", schema: {}, maxTokens: 10 })).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("explicit family models (no runtime listing)", () => {
  it("maps each family only to a validated id of the same family; no network", async () => {
    const f = vi.fn();
    const a = makeAnthropic({ ...TRUSTED, ...MODELS }, f as unknown as typeof fetch);
    expect(await a.resolveModel("sonnet")).toBe("claude-test-sonnet-x");
    expect(await a.resolveModel("haiku")).toBe("claude-test-haiku-x");
    expect(await a.resolveModel("opus")).toBe("claude-test-opus-x");
    expect(await a.resolveModel("../x")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", undefined],
    ["another family", "claude-test-opus-x"],
    ["not a Claude id", "gpt-sonnet"],
    ["injection attempt", "claude-sonnet x"],
  ])("refuses a %s sonnet setting", (_n, v) => {
    expect(familyModel({ ...(v === undefined ? {} : { ANTHROPIC_MODEL_SONNET: v }) }, "sonnet")).toBeNull();
  });
});

describe("gateway draft call", () => {
  const env = { ...TRUSTED, ...MODELS };

  it("one POST to base + /v1/messages, tool offered with auto choice (never forced), no thinking, no redirects", async () => {
    const f = vi.fn(async () =>
      json({ stop_reason: "tool_use", content: [{ type: "tool_use", name: "write_file", input: { version: 1, questions: [] } }], usage: { input_tokens: 100, output_tokens: 20 } }),
    );
    const a = makeAnthropic(env, f as unknown as typeof fetch);
    const r = await a.complete({ model: "claude-test-sonnet-x", system: "sys", user: "u", schema: { type: "object" }, maxTokens: 1500 });
    expect(r).toEqual({ ok: true, text: '{"version":1,"questions":[]}', inputTokens: 100, outputTokens: 20 });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${GW}/v1/messages`);
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("fake-gateway-key");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.tool_choice).toEqual({ type: "auto" });
    expect(body).not.toHaveProperty("thinking");
    expect(body.max_tokens).toBe(1500);
  });

  it("accepts a plain JSON text reply (validated later), rejects anything else", () => {
    expect(extractFile([{ type: "text", text: 'Here:\n{"version":1,"questions":[]}' }])).toBe('{"version":1,"questions":[]}');
    expect(extractFile([{ type: "text", text: "no json here" }])).toBeNull();
    expect(extractFile([{ type: "text", text: "{broken" }])).toBeNull();
  });

  it("a gateway error is one failed attempt: no retry", async () => {
    const f = vi.fn(async () => json({ error: { type: "invalid_request_error" } }, 400));
    const a = makeAnthropic(env, f as unknown as typeof fetch);
    expect((await a.complete({ model: "claude-test-sonnet-x", system: "s", user: "u", schema: {}, maxTokens: 10 })).ok).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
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
