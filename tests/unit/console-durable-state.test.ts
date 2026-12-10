// @vitest-environment node
// Durable Agents-console state: separate function instances (fresh deps and a fresh state
// client per request, as on Netlify with cold starts) share one store through a fake
// PostgREST backend that enforces the same rules as the migration: primary-key conflicts are
// 409, and a status change only matches the expected current status. Fakes only, no network.
import { describe, expect, it, vi } from "vitest";
import {
  handleApprove,
  handlePropose,
  handleReject,
  type ConsoleDeps,
  type GitHubPort,
  type Proposal,
} from "../../netlify/functions/_shared/console-core.mts";
import { failClosedState, makeSupabaseConsoleState, StateUnavailableError } from "../../netlify/functions/_shared/console-state-supabase.mts";

const ADMIN = { userId: "00000000-0000-4000-8000-000000000001", email: "rowan-demo@example.com", isSuperAdmin: true };
const BASE_SHA = "a".repeat(40);
const CURRENT = JSON.stringify({ version: 1, questions: [{ id: "win", prompt: "What went well this week?", maxLength: 280 }] }, null, 2) + "\n";
const NEXT = JSON.stringify({
  version: 1,
  questions: [
    { id: "win", prompt: "What went well for you this week?", maxLength: 280 },
    { id: "obstacle", prompt: "What got in the way?", maxLength: 280 },
    { id: "next", prompt: "What is one small step for next week?", maxLength: 280 },
  ],
});

/** Minimal PostgREST stand-in for the five console tables (eq filters, insert, patch, delete). */
function fakePostgrest() {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    agent_console_proposals: [], agent_console_idempotency: [], agent_console_events: [], agent_console_spend: [], agent_console_audit: [],
  };
  const pk: Record<string, string> = { agent_console_proposals: "id", agent_console_idempotency: "key" };
  let seq = 0;
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").pop()!;
    const rows = tables[table];
    const method = (init?.method ?? "GET").toUpperCase();
    calls.push(`${method} ${table}`);
    const headers = new Headers(init?.headers);
    if (headers.get("apikey") !== "sb_publishable_FAKE" || headers.get("authorization") !== "Bearer user-token") return new Response("[]", { status: 401 });
    if (!rows) return new Response("[]", { status: 404 });
    const filters: Array<[string, string, string]> = [];
    for (const [k, v] of url.searchParams) {
      if (["select", "limit"].includes(k)) continue;
      const i = v.indexOf(".");
      filters.push([k, v.slice(0, i), v.slice(i + 1)]);
    }
    const match = (r: Record<string, unknown>) =>
      filters.every(([k, op, v]) => (op === "eq" ? String(r[k]) === v : op === "gte" ? String(r[k]) >= v : false));
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (method === "GET") return json(rows.filter(match));
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (method === "POST") {
      const key = pk[table];
      if (key && rows.some((r) => r[key] === body[key])) return json({ code: "23505" }, 409);
      rows.push({ id: key ? body[key] : ++seq, ...body });
      return new Response(null, { status: 201 });
    }
    if (method === "PATCH") {
      const hit = rows.filter(match);
      for (const r of hit) Object.assign(r, body);
      return json(hit.map((r) => ({ id: r.id })));
    }
    if (method === "DELETE") {
      tables[table] = rows.filter((r) => !match(r));
      return new Response(null, { status: 204 });
    }
    return json([], 405);
  }) as typeof fetch;
  return { fetchImpl, tables, calls };
}

function shared() {
  const db = fakePostgrest();
  const github = {
    canWrite: () => true,
    getFile: vi.fn(async () => ({ sha: BASE_SHA, content: CURRENT })),
    putFile: vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5)); // let a concurrent approval interleave
      return { ok: true as const, commitSha: "c".repeat(40) };
    }),
  } satisfies GitHubPort;
  let t = Date.parse("2026-12-10T12:00:00Z");
  /** A fresh "function instance": new deps and a new state client, nothing shared in memory. */
  const instance = (): ConsoleDeps => ({
    verifyUser: async () => ADMIN,
    github,
    anthropic: { available: () => true, resolveModel: async (a: string) => `fake-${a}-model`, complete: vi.fn() },
    netlify: { checkProduction: vi.fn() },
    state: makeSupabaseConsoleState({ fetch: db.fetchImpl, url: "https://demo.example.com", publishableKey: "sb_publishable_FAKE", accessToken: "user-token" }),
    repo: { readText: async () => null, listDir: async () => [] },
    env: {},
    now: () => (t += 1000),
  });
  return { db, github, instance };
}

const post = (p: string, body: unknown, key?: string) =>
  new Request(`http://localhost/api/agents/${p}`, {
    method: "POST",
    headers: { authorization: "Bearer user-token", "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
    body: JSON.stringify(body),
  });

async function proposeIn(deps: ConsoleDeps): Promise<Proposal> {
  const r = await handlePropose(post("propose", { source: "manual", content: NEXT }), deps);
  expect(r.status).toBe(201);
  return ((await r.json()) as { proposal: Proposal }).proposal;
}

describe("durable console state across separate function instances", () => {
  it("a proposal made in one instance is approved in another, exactly one commit", async () => {
    const { db, github, instance } = shared();
    const p = await proposeIn(instance());
    const r = await handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-aaaaaaaaaaaaaaaa"), instance());
    expect(r.status).toBe(200);
    expect(github.putFile).toHaveBeenCalledTimes(1);
    expect(db.tables.agent_console_proposals![0]!.status).toBe("committed");
    expect(db.tables.agent_console_audit!.length).toBeGreaterThanOrEqual(2);
  });

  it("a replayed Idempotency-Key in a third instance returns the stored result, no second commit", async () => {
    const { github, instance } = shared();
    const p = await proposeIn(instance());
    const first = await handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-bbbbbbbbbbbbbbbb"), instance());
    const again = await handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-bbbbbbbbbbbbbbbb"), instance());
    expect(again.status).toBe(first.status);
    expect(await again.json()).toEqual(await first.json());
    expect(github.putFile).toHaveBeenCalledTimes(1);
  });

  it("two concurrent approvals with different keys in different instances commit once", async () => {
    const { github, instance } = shared();
    const p = await proposeIn(instance());
    const [a, b] = await Promise.all([
      handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-cccccccccccccccc"), instance()),
      handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-dddddddddddddddd"), instance()),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(github.putFile).toHaveBeenCalledTimes(1);
  });

  it("a rejection in one instance blocks approval in another", async () => {
    const { github, instance } = shared();
    const p = await proposeIn(instance());
    expect((await handleReject(post("reject", { proposalId: p.id }), instance())).status).toBe(200);
    const r = await handleApprove(post("approve", { proposalId: p.id, diffHash: p.diffHash }, "key-eeeeeeeeeeeeeeee"), instance());
    expect(r.status).toBe(409);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("rate-limit events persist across instances", async () => {
    const { instance } = shared();
    for (let i = 0; i < 20; i++) await proposeIn(instance());
    const r = await handlePropose(post("propose", { source: "manual", content: NEXT }), instance());
    expect(r.status).toBe(429);
  });
});

describe("fail closed until configured", () => {
  it("every state call throws StateUnavailableError", async () => {
    const s = failClosedState();
    await expect(s.getProposal("x")).rejects.toBeInstanceOf(StateUnavailableError);
    await expect(s.claimIdempotency("k", { state: "in_progress", userId: "u", proposalId: "p" })).rejects.toBeInstanceOf(StateUnavailableError);
  });

  it("propose with no durable store commits and stores nothing", async () => {
    const github = { canWrite: () => true, getFile: vi.fn(async () => ({ sha: BASE_SHA, content: CURRENT })), putFile: vi.fn() };
    const deps: ConsoleDeps = {
      verifyUser: async () => ADMIN, github, anthropic: { available: () => true, resolveModel: async (a: string) => `fake-${a}-model`, complete: vi.fn() }, netlify: { checkProduction: vi.fn() },
      state: failClosedState(), repo: { readText: async () => null, listDir: async () => [] }, env: {}, now: () => Date.now(),
    };
    await expect(handlePropose(post("propose", { source: "manual", content: NEXT }), deps)).rejects.toBeInstanceOf(StateUnavailableError);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("a refused store response (RLS / wrong token) is treated as unavailable, not as empty", async () => {
    const db = fakePostgrest();
    const s = makeSupabaseConsoleState({ fetch: db.fetchImpl, url: "https://demo.example.com", publishableKey: "sb_publishable_FAKE", accessToken: "other-token" });
    await expect(s.getProposal("x")).rejects.toBeInstanceOf(StateUnavailableError);
  });
});
