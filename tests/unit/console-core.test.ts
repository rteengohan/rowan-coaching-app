// @vitest-environment node
// Agents console core: every blocked case, with fakes only. No network, no real env tokens.
import { describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import {
  ALLOWED_PATH,
  checkPath,
  handleApprove,
  handleDeployStatus,
  handleList,
  handlePropose,
  handleReject,
  sha256Hex,
  validateCheckinQuestions,
  type AnthropicPort,
  type ConsoleDeps,
  type ConsoleState,
  type Env,
  type GitHubPort,
  type IdemRecord,
  type Proposal,
  type RepoFiles,
} from "../../netlify/functions/_shared/console-core.mts";

const ROOT = path.resolve(__dirname, "../..");
const BASE_SHA = "a".repeat(40);
const COMMIT_SHA = "c".repeat(40);
const ADMIN = { userId: "00000000-0000-4000-8000-000000000001", email: "rowan-demo@example.com", isSuperAdmin: true };

const CURRENT = JSON.stringify(
  { version: 1, questions: [{ id: "win", prompt: "What went well this week?", maxLength: 280 }] },
  null,
  2,
) + "\n";
const NEXT = JSON.stringify({
  version: 1,
  questions: [
    { id: "win", prompt: "What went well for you this week?", maxLength: 280 },
    { id: "next", prompt: "What is one small step for next week?", hint: "Keep it small.", maxLength: 280 },
  ],
});

class FakeState implements ConsoleState {
  draftSlots = new Map<string, number>();
  async claimDraftSlot(day: string, _u: string, max: number) { const n = this.draftSlots.get(day) ?? 0; if (n >= max) return false; this.draftSlots.set(day, n + 1); return true; }
  proposals = new Map<string, Proposal>();
  idem = new Map<string, IdemRecord>();
  events: Array<{ kind: string; userId: string; at: number }> = [];
  spend = new Map<string, number>();
  audit: unknown[] = [];
  async getProposal(id: string) { const p = this.proposals.get(id); return p ? structuredClone(p) : null; }
  async putProposal(p: Proposal) { this.proposals.set(p.id, structuredClone(p)); }
  async transitionProposal(id: string, from: Proposal["status"], next: Proposal) { const c = this.proposals.get(id); if (!c || c.status !== from) return false; this.proposals.set(id, structuredClone(next)); return true; }
  async claimIdempotency(k: string, r: IdemRecord) { const e = this.idem.get(k); if (e) return e; this.idem.set(k, r); return null; }
  async setIdempotency(k: string, r: IdemRecord) { this.idem.set(k, r); }
  async releaseIdempotency(k: string) { this.idem.delete(k); }
  async recordEvent(kind: "propose" | "approve", userId: string, at: number) { this.events.push({ kind, userId, at }); }
  async countEvents(kind: string, userId: string, since: number) { return this.events.filter((e) => e.kind === kind && e.userId === userId && e.at >= since).length; }
  async addSpend(d: string, u: number) { this.spend.set(d, (this.spend.get(d) ?? 0) + u); }
  async getSpend(d: string) { return this.spend.get(d) ?? 0; }
  async appendAudit(e: unknown) { this.audit.push(e); }
}

/** Read-only view of this repo's real .claude/ and knowledge/ folders (files, not secrets). */
const repoFs: RepoFiles = {
  async readText(rel) { try { return await fs.readFile(path.join(ROOT, rel), "utf8"); } catch { return null; } },
  async listDir(rel, recursive = false) {
    try {
      const entries = await fs.readdir(path.join(ROOT, rel), { recursive, withFileTypes: true });
      return entries.filter((e) => e.isFile()).map((e) => path.relative(path.join(ROOT, rel), path.join(e.parentPath, e.name)).split(path.sep).join("/"));
    } catch { return []; }
  },
};

function makeDeps(over: { user?: typeof ADMIN | null; env?: Env; fileSha?: string; anthropic?: AnthropicPort } = {}) {
  const file = { sha: over.fileSha ?? BASE_SHA, content: CURRENT };
  const github = {
    canWrite: () => true,
    getFile: vi.fn(async () => ({ ...file })),
    putFile: vi.fn(async () => ({ ok: true as const, commitSha: COMMIT_SHA })),
  } satisfies GitHubPort;
  const anthropic = over.anthropic ?? { available: () => true, resolveModel: async (a: string) => `fake-${a}-model`, complete: vi.fn(async () => ({ ok: true as const, text: NEXT, inputTokens: 1000, outputTokens: 500 })) };
  const state = new FakeState();
  let t = Date.parse("2026-12-10T12:00:00Z");
  const deps: ConsoleDeps = {
    verifyUser: async () => (over.user === undefined ? ADMIN : over.user),
    github,
    anthropic,
    netlify: { checkProduction: vi.fn(async () => ({ state: "live" as const, url: "https://demo.example.com" })) },
    state,
    repo: repoFs,
    env: over.env ?? {},
    now: () => (t += 1000),
  };
  return { deps, github, anthropic, state, file };
}

const req = (p: string, init: { method?: string; body?: unknown; key?: string } = {}) =>
  new Request(`http://localhost/api/agents/${p}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: { authorization: "Bearer fake-test-token", "content-type": "application/json", ...(init.key ? { "idempotency-key": init.key } : {}) },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });

async function propose(deps: ConsoleDeps, content = NEXT) {
  const r = await handlePropose(req("propose", { body: { source: "manual", content } }), deps);
  return { status: r.status, body: (await r.json()) as { proposal: Proposal; code?: string } };
}
const approve = (deps: ConsoleDeps, p: { id: string; diffHash: string }, key = "key-0000000000000001") =>
  handleApprove(req("approve", { body: { proposalId: p.id, diffHash: p.diffHash }, key }), deps);

describe("authorization (every handler)", () => {
  const all = [
    () => req("list"),
    () => req("propose", { body: { source: "manual", content: NEXT } }),
    () => req("approve", { body: { proposalId: "x", diffHash: "y" }, key: "key-0000000000000001" }),
    () => req("reject", { body: { proposalId: "x" } }),
    () => req(`deploy-status?commit=${COMMIT_SHA}`),
  ];
  const handlers = [handleList, handlePropose, handleApprove, handleReject, handleDeployStatus];
  it("no user -> 401", async () => {
    for (const [i, h] of handlers.entries()) expect((await h(all[i]!(), makeDeps({ user: null }).deps)).status).toBe(401);
  });
  it("signed in without the super-admin flag -> 403, nothing committed", async () => {
    const { deps, github } = makeDeps({ user: { ...ADMIN, isSuperAdmin: false } });
    for (const [i, h] of handlers.entries()) expect((await h(all[i]!(), deps)).status).toBe(403);
    expect(github.putFile).not.toHaveBeenCalled();
  });
});

describe("path allowlist", () => {
  it.each([
    "content/../content/checkin-questions.json", "/content/checkin-questions.json", "./content/checkin-questions.json",
    "content\\checkin-questions.json", "content/checkin-questions.json%00", "content%2Fcheckin-questions.json",
    "Content/checkin-questions.json", "content/CHECKIN-QUESTIONS.JSON", "content/checkin-questions.json.bak",
    "content//checkin-questions.json", "content/checkin-questiоns.json" /* Cyrillic o */, "content/checkin-questions.json\n",
    ".env", "src/main.tsx", "netlify.toml", "",
  ])("refuses %j", async (p) => {
    expect(checkPath(p).ok).toBe(false);
    const { deps, github } = makeDeps();
    const r = await handlePropose(req("propose", { body: { source: "manual", content: NEXT, path: p } }), deps);
    expect(r.status).toBe(400);
    expect(github.getFile).not.toHaveBeenCalled();
  });
  it("accepts only the exact path", () => expect(checkPath(ALLOWED_PATH)).toEqual({ ok: true, path: ALLOWED_PATH }));
});

describe("schema validation", () => {
  it("accepts the real content file", async () => {
    expect(validateCheckinQuestions(await fs.readFile(path.join(ROOT, ALLOWED_PATH), "utf8"))).toEqual([]);
  });
  it.each([
    ["extra top-level key", { version: 1, questions: [{ id: "a", prompt: "p", maxLength: 1 }], x: 1 }],
    ["duplicate ids", { version: 1, questions: [{ id: "a", prompt: "p", maxLength: 1 }, { id: "a", prompt: "q", maxLength: 1 }] }],
    ["bad id", { version: 1, questions: [{ id: "A b", prompt: "p", maxLength: 1 }] }],
    ["too many", { version: 1, questions: Array.from({ length: 7 }, (_, i) => ({ id: `q${i}`, prompt: "p", maxLength: 1 })) }],
    ["missing maxLength", { version: 1, questions: [{ id: "a", prompt: "p" }] }],
    ["wrong version", { version: 2, questions: [{ id: "a", prompt: "p", maxLength: 1 }] }],
  ])("refuses %s (422, nothing stored)", async (_n, v) => {
    const { deps, state } = makeDeps();
    const r = await propose(deps, JSON.stringify(v));
    expect(r.status).toBe(422);
    expect(r.body.code).toBe("schema_invalid");
    expect(state.proposals.size).toBe(0);
  });
  it("refuses non-JSON", async () => expect((await propose(makeDeps().deps, "{nope")).status).toBe(422));
});

describe("manual proposal flow", () => {
  it("propose -> diff -> reject", async () => {
    const { deps, github, state } = makeDeps();
    const { status, body } = await propose(deps);
    expect(status).toBe(201);
    const p = body.proposal;
    expect(p.status).toBe("pending");
    expect(p.baseSha).toBe(BASE_SHA);
    expect(p.diffHash).toBe(sha256Hex(p.after));
    expect(p.diff.some((l) => l.op === "add")).toBe(true);
    expect(p.diff.some((l) => l.op === "del")).toBe(true);
    const r = await handleReject(req("reject", { body: { proposalId: p.id } }), deps);
    expect(r.status).toBe(200);
    expect(state.proposals.get(p.id)?.status).toBe("rejected");
    expect((await approve(deps, p)).status).toBe(409);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("propose -> approve once -> exactly one putFile on main", async () => {
    const { deps, github, state } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    const r = await approve(deps, p);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ status: "committed", commitSha: COMMIT_SHA, branch: "main" });
    expect(github.putFile).toHaveBeenCalledTimes(1);
    expect((github.putFile.mock.calls as unknown as Array<[unknown]>)[0]![0]).toMatchObject({ branch: "main", path: ALLOWED_PATH, content: p.after, sha: BASE_SHA });
    expect(state.audit).toContainEqual(expect.objectContaining({ action: "approve", outcome: "ok", commitSha: COMMIT_SHA }));
  });

  it("replayed Idempotency-Key returns the original result, no second putFile", async () => {
    const { deps, github } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    const a = await (await approve(deps, p, "same-key-000000001")).json();
    const b = await approve(deps, p, "same-key-000000001");
    expect(b.status).toBe(200);
    expect(await b.json()).toEqual(a);
    expect(github.putFile).toHaveBeenCalledTimes(1);
  });

  it("double tap with a new key is refused, no second putFile", async () => {
    const { deps, github } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    await approve(deps, p, "tap-one-0000000001");
    expect((await approve(deps, p, "tap-two-0000000002")).status).toBe(409);
    expect(github.putFile).toHaveBeenCalledTimes(1);
  });

  it("missing Idempotency-Key is refused", async () => {
    const { deps, github } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    const r = await handleApprove(req("approve", { body: { proposalId: p.id, diffHash: p.diffHash } }), deps);
    expect(r.status).toBe(400);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("changed diffHash is refused", async () => {
    const { deps, github } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    const r = await approve(deps, { id: p.id, diffHash: sha256Hex("something else") });
    expect(r.status).toBe(409);
    expect(((await r.json()) as { code: string }).code).toBe("diff_changed");
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("another user cannot approve someone else's proposal", async () => {
    const { deps, github } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    const other = { ...deps, verifyUser: async () => ({ ...ADMIN, userId: "00000000-0000-4000-8000-000000000002" }) };
    expect((await approve(other, p)).status).toBe(403);
    expect(github.putFile).not.toHaveBeenCalled();
  });

  it("stale file sha -> 409, never overwritten", async () => {
    const { deps, github, file, state } = makeDeps();
    const p = (await propose(deps)).body.proposal;
    file.sha = "b".repeat(40); // main changed after the proposal
    github.getFile.mockImplementation(async () => ({ ...file }));
    const r = await approve(deps, p);
    expect(r.status).toBe(409);
    expect(((await r.json()) as { code: string }).code).toBe("stale");
    expect(github.putFile).not.toHaveBeenCalled();
    expect(state.proposals.get(p.id)?.status).toBe("stale");
  });

  it("GitHub conflict at write time -> 409 stale", async () => {
    const { deps, github } = makeDeps();
    github.putFile.mockImplementation(async () => ({ ok: false, reason: "conflict", status: 409 }) as never);
    const p = (await propose(deps)).body.proposal;
    expect((await approve(deps, p)).status).toBe(409);
  });
});

describe("rate limits", () => {
  it("approvals over 5 per hour -> 429", async () => {
    const { deps, github, state } = makeDeps();
    for (let i = 0; i < 5; i++) await state.recordEvent("approve", ADMIN.userId, deps.now());
    const p = (await propose(deps)).body.proposal;
    const r = await approve(deps, p);
    expect(r.status).toBe(429);
    expect(github.putFile).not.toHaveBeenCalled();
  });
  it("proposals over 20 per hour -> 429", async () => {
    const { deps, state } = makeDeps();
    for (let i = 0; i < 20; i++) await state.recordEvent("propose", ADMIN.userId, deps.now());
    expect((await propose(deps)).status).toBe(429);
  });
});

describe("agent (paid) proposals", () => {
  const paidEnv: Env = { PAID_ACTIONS_ENABLED: "true", ANTHROPIC_API_KEY: "fake-not-a-key", ANTHROPIC_MODEL_OPUS: "fake-model-id" };
  const agentBody = { source: "agent", agentId: "coaching-product-specialist", instruction: "Make the obstacle question gentler." };

  it("gateway unavailable -> 403 Needs account, anthropic never called (PAID_ACTIONS_ENABLED is irrelevant)", async () => {
    const anthropic = { available: () => false, resolveModel: vi.fn(async () => "x"), complete: vi.fn() };
    const { deps } = makeDeps({ anthropic, env: { PAID_ACTIONS_ENABLED: "true" } });
    const r = await handlePropose(req("propose", { body: agentBody }), deps);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ label: "Needs account", code: "needs_account" });
    expect(anthropic.resolveModel).not.toHaveBeenCalled();
    expect(anthropic.complete).not.toHaveBeenCalled();
  });

  it("no gateway model for the agent's family -> 503, no draft slot used, never called", async () => {
    const anthropic = { available: () => true, resolveModel: vi.fn(async () => null), complete: vi.fn() };
    const { deps, state } = makeDeps({ anthropic });
    const r = await handlePropose(req("propose", { body: agentBody }), deps);
    expect(r.status).toBe(503);
    expect(anthropic.complete).not.toHaveBeenCalled();
    expect([...state.draftSlots.values()].reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("class limit: at most 2 agent drafts per day, even when 4 run concurrently; manual and approval unaffected", async () => {
    const { deps, anthropic, github } = makeDeps();
    const runs = await Promise.all(
      [0, 1, 2, 3].map((i) => handlePropose(req("propose", { body: { ...agentBody, instruction: `Reword question ${i}` } }), deps)),
    );
    const codes = await Promise.all(runs.map(async (r) => [r.status, ((await r.json()) as { code?: string }).code] as const));
    expect(anthropic.complete).toHaveBeenCalledTimes(2);
    expect(codes.filter(([st, c]) => st === 429 && c === "draft_limit")).toHaveLength(2);
    const drafted = (await Promise.all(runs.filter((r) => r.status === 201))).length;
    expect(drafted).toBeLessThanOrEqual(2);
    // A manual proposal still works, and approving a drafted proposal is never blocked by the limit.
    const m = await propose(deps, NEXT.replace("small step", "tiny step"));
    expect(m.status).toBe(201);
    const ok = await approve(deps, m.body.proposal, "key-limit-000000000001");
    expect(ok.status).toBe(200);
    expect(github.putFile).toHaveBeenCalledTimes(1);
  });

  it("approval of an agent proposal is not blocked by the spend cap (already paid)", async () => {
    const { deps, state } = makeDeps({ env: { AGENT_DAILY_SPEND_CAP_USD: "0.000001" } });
    const r = await handlePropose(req("propose", { body: agentBody }), deps);
    expect(r.status).toBe(201);
    const p = ((await r.json()) as { proposal: Proposal }).proposal;
    expect(await state.getSpend("2026-12-10")).toBeGreaterThan(0);
    expect((await approve(deps, p, "key-spent-00000000001")).status).toBe(200);
  });

  it("with fakes configured: calls the agent once, validates output, records spend", async () => {
    const { deps, anthropic, state } = makeDeps({ env: paidEnv });
    const agentId = "coaching-product-specialist";
    const alias = (await repoFs.readText(`.claude/agents/${agentId}.md`))!.match(/^model:\s*(\w+)/m)![1]!;
    deps.env = { ...paidEnv, [`ANTHROPIC_MODEL_${alias.toUpperCase()}`]: "fake-model-id" };
    const r = await handlePropose(req("propose", { body: agentBody }), deps);
    expect(r.status).toBe(201);
    expect(anthropic.complete).toHaveBeenCalledTimes(1);
    const call = (anthropic.complete as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { system: string; user: string };
    expect(call.system).toContain("## Skill:");
    expect(call.system).toContain(`knowledge/${agentId}/`);
    expect(call.user).toContain("Instruction from the super admin");
    expect([...state.spend.values()][0]).toBeGreaterThan(0);
  });

  it("instruction with an email or phone is refused before Claude", async () => {
    const { deps, anthropic } = makeDeps({ env: { ...paidEnv, ANTHROPIC_MODEL_SONNET: "x", ANTHROPIC_MODEL_HAIKU: "x" } });
    const r = await handlePropose(req("propose", { body: { ...agentBody, instruction: "Ask juniper@example.com about 555-0123 4567" } }), deps);
    expect(r.status).toBe(400);
    expect(anthropic.complete).not.toHaveBeenCalled();
  });

  it("spend cap reached -> refused, anthropic never called", async () => {
    const { deps, anthropic, state } = makeDeps({ env: { ...paidEnv, ANTHROPIC_MODEL_SONNET: "x", ANTHROPIC_MODEL_HAIKU: "x", AGENT_DAILY_SPEND_CAP_USD: "0.50" } });
    await state.addSpend("2026-12-10", 0.5);
    const r = await handlePropose(req("propose", { body: agentBody }), deps);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { code: string }).code).toBe("spend_cap");
    expect(anthropic.complete).not.toHaveBeenCalled();
  });

  it("agent refusal is surfaced and nothing is stored", async () => {
    const refusing: AnthropicPort = { available: () => true, resolveModel: async (a: string) => `fake-${a}-model`, complete: vi.fn(async () => ({ ok: false as const, reason: "refusal" as const })) };
    const { deps, state } = makeDeps({ env: { ...paidEnv, ANTHROPIC_MODEL_SONNET: "x", ANTHROPIC_MODEL_HAIKU: "x" }, anthropic: refusing });
    expect((await handlePropose(req("propose", { body: agentBody }), deps)).status).toBe(502);
    expect(state.proposals.size).toBe(0);
  });
});

describe("list and deploy status", () => {
  it("lists 21 agents with name and model alias, no secrets", async () => {
    const r = await handleList(req("list"), makeDeps().deps);
    expect(r.status).toBe(200);
    const j = (await r.json()) as { agents: Array<{ id: string; name: string; model: string; knowledgeCount: number; personality: string }>; capabilities: Record<string, string> };
    expect(j.agents).toHaveLength(21);
    expect(j.agents.find((a) => a.id === "business-risk-reviewer")?.name).toBe("Arden");
    for (const a of j.agents) {
      expect(a.name).toMatch(/^[A-Z]/);
      expect(["opus", "sonnet", "haiku"]).toContain(a.model);
      expect(a.knowledgeCount).toBeGreaterThan(0);
      expect(a.personality.length).toBeGreaterThan(0);
    }
    expect(j.agents.find((a) => a.id === "agent-console-engineer")?.name).toBe("Arlo");
    expect(j.capabilities.agentDraft).toBe("Live"); // fake gateway available; nothing is called on list
  });

  it("deploy status: live only on the exact production stamp; pending or unverified otherwise", async () => {
    const { deps } = makeDeps();
    const r2 = await handleDeployStatus(req(`deploy-status?commit=${COMMIT_SHA}`), deps);
    expect(await r2.json()).toMatchObject({ state: "live", label: "Live", commit: COMMIT_SHA });
    deps.netlify = { checkProduction: async () => { throw new Error("timeout"); } };
    expect(await (await handleDeployStatus(req(`deploy-status?commit=${COMMIT_SHA}`), deps)).json()).toMatchObject({ state: "unverified" });
    expect((await handleDeployStatus(req("deploy-status?commit=../x"), deps)).status).toBe(400);
  });
});

describe("no real env", () => {
  it("core never reads process.env (env is injected)", async () => {
    const src = await fs.readFile(path.join(ROOT, "netlify/functions/_shared/console-core.mts"), "utf8");
    expect(src).not.toMatch(/process\.env/);
  });
});
