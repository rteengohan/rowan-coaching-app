/*
 * Real adapters for the Agents console. Owner: Arlo. Reviewers: Ines, Vera.
 *
 * Secrets are read from process.env inside functions only (Rowan enters them in Netlify,
 * Functions scope, marked secret). Nothing here logs headers, tokens or file contents.
 * Unit tests never import this file: they inject fakes into console-core.mts.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { PRODUCTION_ORIGIN } from "./console-core.mts";
import type {
  AnthropicPort,
  AnthropicResult,
  AuditEntry,
  ConsoleState,
  DeployInfo,
  Env,
  GitHubFile,
  GitHubPort,
  IdemRecord,
  NetlifyPort,
  Proposal,
  PutResult,
  RepoFiles,
} from "./console-core.mts";

export const REPO = "rteengohan/rowan-coaching-app";
const GH = "https://api.github.com";

/* ------------------------------------------------------------------ GitHub (contents API) */

/** fetch with a hard timeout, so a hung provider can never hold a function open. */
function timed(ms: number): typeof fetch {
  return ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
    fetch(input, { ...init, signal: AbortSignal.timeout(ms) })) as typeof fetch;
}

export function makeGitHub(env: Env, f: typeof fetch = timed(10_000)): GitHubPort {
  const token = env.GITHUB_TOKEN ?? "";
  const headers = (write: boolean): Record<string, string> => {
    const h: Record<string, string> = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "rowan-coaching-agents-console" };
    // Reads of this public repo work without a token (lower rate limit); writes require it.
    if (token) h.authorization = `Bearer ${token}`;
    if (write) h["content-type"] = "application/json";
    return h;
  };
  const url = (p: string) => `${GH}/repos/${REPO}/contents/${p.split("/").map(encodeURIComponent).join("/")}`;
  return {
    canWrite: () => token.length > 0,
    async getFile(branch, p): Promise<GitHubFile | null> {
      const r = await f(`${url(p)}?ref=${branch}`, { headers: headers(false) });
      if (!r.ok) return null;
      const j = (await r.json()) as { sha?: string; content?: string; encoding?: string; type?: string };
      if (j.type !== "file" || typeof j.sha !== "string" || j.encoding !== "base64" || typeof j.content !== "string") return null;
      return { sha: j.sha, content: Buffer.from(j.content, "base64").toString("utf8") };
    },
    async putFile({ branch, path: p, content, sha, message }): Promise<PutResult> {
      if (!token) return { ok: false, reason: "error", status: 401 };
      // PUT with the expected blob sha: GitHub returns 409 if the file changed, so this never overwrites.
      const r = await f(url(p), {
        method: "PUT",
        headers: headers(true),
        body: JSON.stringify({ message, content: Buffer.from(content, "utf8").toString("base64"), sha, branch }),
      });
      if (r.status === 409 || r.status === 422) return { ok: false, reason: "conflict", status: r.status };
      if (!r.ok) return { ok: false, reason: "error", status: r.status };
      const j = (await r.json()) as { commit?: { sha?: string }; content?: { path?: string } };
      // Verify GitHub wrote exactly the allowlisted path (it echoes the path it changed).
      if (j.content?.path !== p) return { ok: false, reason: "error", status: r.status };
      return j.commit?.sha && /^[0-9a-f]{40}$/.test(j.commit.sha) ? { ok: true, commitSha: j.commit.sha } : { ok: false, reason: "error", status: r.status };
    },
  };
}

/* ------------------------------------------------------------------ Claude via the Netlify AI Gateway */

/** A bare HTTPS origin with no credentials, port, query or fragment, or null. */
function strictHttpsUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return null;
  return u;
}

/**
 * The trusted gateway endpoint base, or null. Trust comes ONLY from the platform-injected
 * gateway URL (NETLIFY_AI_GATEWAY_URL, or NETLIFY_AI_GATEWAY_BASE_URL): any *.netlify.app host
 * is NOT trusted, because ordinary sites there can be attacker-controlled. ANTHROPIC_BASE_URL,
 * when present, must share that exact origin; an override to any other origin is refused.
 * The public Anthropic API is never used, so a personal key can never be billed.
 */
export function gatewayBase(env: Env): string | null {
  const trusted = strictHttpsUrl(env.NETLIFY_AI_GATEWAY_URL ?? env.NETLIFY_AI_GATEWAY_BASE_URL);
  if (!trusted) return null;
  const anthropic = env.ANTHROPIC_BASE_URL === undefined ? null : strictHttpsUrl(env.ANTHROPIC_BASE_URL);
  if (env.ANTHROPIC_BASE_URL !== undefined && !anthropic) return null;
  if (anthropic && anthropic.origin !== trusted.origin) return null;
  const chosen = anthropic ?? trusted;
  return `${chosen.origin}${chosen.pathname.replace(/\/+$/, "")}`;
}

/** Gateway-issued credential only. A personal ANTHROPIC_API_KEY is never used. */
export function gatewayKey(env: Env): string | null {
  const k = env.NETLIFY_AI_GATEWAY_KEY ?? "";
  return k.length >= 8 ? k : null;
}

const MODEL_FAMILIES = new Set(["opus", "sonnet", "haiku"]);

/**
 * The model for an agent family comes from an explicit, non-secret Netlify setting
 * (ANTHROPIC_MODEL_OPUS / _SONNET / _HAIKU; class defaults are documented outside the repo).
 * The value must be a Claude model id of that same family. No runtime model listing.
 */
export function familyModel(env: Env, alias: string): string | null {
  if (!MODEL_FAMILIES.has(alias)) return null;
  const v = env[`ANTHROPIC_MODEL_${alias.toUpperCase()}`] ?? "";
  if (!/^claude-[a-z0-9][a-z0-9.-]{2,60}$/.test(v)) return null;
  return v.split("-").includes(alias) ? v : null;
}

/** Pull the JSON file out of the reply: the write_file tool input, else one JSON object in text. */
export function extractFile(content: Array<{ type: string; name?: string; input?: unknown; text?: string }>): string | null {
  const call = content.find((c) => c.type === "tool_use" && c.name === "write_file");
  if (call && call.input && typeof call.input === "object") return JSON.stringify(call.input);
  const text = content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.stringify(JSON.parse(text.slice(start, end + 1)));
  } catch {
    return null;
  }
}

export function makeAnthropic(env: Env, f: typeof fetch = timed(50_000)): AnthropicPort {
  const base = gatewayBase(env);
  const key = gatewayKey(env);
  return {
    available: () => base !== null && key !== null,

    async resolveModel(alias) {
      return base && key ? familyModel(env, alias) : null;
    },

    async complete({ model, system, user, schema, maxTokens }): Promise<AnthropicResult> {
      if (!base || !key) return { ok: false, reason: "error" };
      // Compatible structured output: offer exactly one tool with the file schema and let the
      // model choose it (tool_choice "auto"); forced tool choice is rejected by the newest
      // models. No extended thinking. A plain JSON reply is also accepted, and the server then
      // validates it against the schema. One request, no retries.
      const r = await f(`${base}/v1/messages`, {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: "user", content: user }],
          tools: [{ name: "write_file", description: "Write the complete new check-in questions file. Call this exactly once.", input_schema: schema }],
          tool_choice: { type: "auto" },
        }),
      });
      if (!r.ok) return { ok: false, reason: "error" };
      const j = (await r.json()) as {
        stop_reason?: string;
        content?: Array<{ type: string; name?: string; input?: unknown; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const inputTokens = j.usage?.input_tokens ?? 0;
      const outputTokens = j.usage?.output_tokens ?? 0;
      if (j.stop_reason === "refusal") return { ok: false, reason: "refusal", inputTokens, outputTokens };
      if (j.stop_reason === "max_tokens") return { ok: false, reason: "max_tokens", inputTokens, outputTokens };
      const text = extractFile(j.content ?? []);
      return text ? { ok: true, text, inputTokens, outputTokens } : { ok: false, reason: "error", inputTokens, outputTokens };
    },
  };
}

/* ------------------------------------------------------------------ production deploy check (public, no token) */

/**
 * Reads the public build stamp of the one production site, bypassing caches. "live" only for
 * an exact full-SHA match built in the production context; anything else is pending or
 * unverified. Fixed origin, no redirects, short timeout, no credentials.
 */
export function makeNetlify(_env: Env, f: typeof fetch = timed(8_000)): NetlifyPort {
  return {
    async checkProduction(commitSha): Promise<DeployInfo> {
      const url = PRODUCTION_ORIGIN;
      try {
        const r = await f(`${url}/version.json?cb=${Date.now()}`, {
          redirect: "error",
          cache: "no-store",
          headers: { "cache-control": "no-cache", pragma: "no-cache", accept: "application/json" },
        });
        if (!r.ok) return { state: "unverified", url };
        const j = (await r.json()) as { commit?: unknown; context?: unknown };
        const served = typeof j.commit === "string" && /^[0-9a-f]{40}$/.test(j.commit) ? j.commit : undefined;
        if (served === commitSha && j.context === "production") return { state: "live", url, servedCommit: served };
        return { state: "pending", url, ...(served ? { servedCommit: served } : {}) };
      } catch {
        return { state: "unverified", url };
      }
    },
  };
}

/* ------------------------------------------------------------------ repo files (read-only) */

/**
 * Reads agent definitions, skills and knowledge from the deployed bundle. On Netlify these
 * folders must be shipped with the functions (`included_files` in netlify.toml, owned by Nell).
 */
export function makeRepoFiles(root: string = process.cwd()): RepoFiles {
  const abs = (rel: string) => {
    const p = path.resolve(root, rel);
    if (p !== root && !p.startsWith(root + path.sep)) throw new Error("outside repo");
    return p;
  };
  async function walk(dir: string, prefix: string, recursive: boolean): Promise<string[]> {
    const out: string[] = [];
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isFile()) out.push(rel);
      else if (recursive && e.isDirectory()) out.push(...(await walk(path.join(dir, e.name), rel, true)));
    }
    return out.sort();
  }
  return {
    async readText(rel) {
      try {
        return await fs.readFile(abs(rel), "utf8");
      } catch {
        return null;
      }
    },
    async listDir(rel, recursive = false) {
      try {
        return await walk(abs(rel), "", recursive);
      } catch {
        return [];
      }
    },
  };
}

/* ------------------------------------------------------------------ state */

/**
 * IN-MEMORY, PER-INSTANCE, NOT DURABLE. Proposals, idempotency keys, rate-limit counters,
 * spend and the audit log live in this process only. On Netlify each function (propose,
 * approve, ...) runs in its own instances, so a proposal created by agents-propose is NOT
 * visible to agents-approve, and everything is lost on a cold start. This is fine for the
 * local runner and tests only. The durable store is Decision for Rowan Q (Netlify Blobs or a
 * Supabase table under RLS); swap it in behind ConsoleState without touching console-core.
 */
export class MemoryState implements ConsoleState {
  proposals = new Map<string, Proposal>();
  idem = new Map<string, IdemRecord>();
  events: Array<{ kind: string; userId: string; at: number }> = [];
  spend = new Map<string, number>();
  audit: AuditEntry[] = [];

  async getProposal(id: string) {
    const p = this.proposals.get(id);
    return p ? structuredClone(p) : null;
  }
  async putProposal(p: Proposal) {
    if (this.proposals.has(p.id)) throw new Error("proposal exists");
    this.proposals.set(p.id, structuredClone(p));
  }
  async transitionProposal(id: string, from: Proposal["status"], next: Proposal) {
    const cur = this.proposals.get(id);
    if (!cur || cur.status !== from) return false;
    this.proposals.set(id, structuredClone(next));
    return true;
  }
  async claimIdempotency(key: string, rec: IdemRecord) {
    const existing = this.idem.get(key);
    if (existing) return existing;
    this.idem.set(key, rec);
    return null;
  }
  async setIdempotency(key: string, rec: IdemRecord) {
    this.idem.set(key, rec);
  }
  async releaseIdempotency(key: string) {
    this.idem.delete(key);
  }
  async recordEvent(kind: "propose" | "approve", userId: string, at: number) {
    this.events.push({ kind, userId, at });
  }
  async countEvents(kind: "propose" | "approve", userId: string, since: number) {
    return this.events.filter((e) => e.kind === kind && e.userId === userId && e.at >= since).length;
  }
  async addSpend(day: string, usd: number) {
    this.spend.set(day, (this.spend.get(day) ?? 0) + usd);
  }
  async getSpend(day: string) {
    return this.spend.get(day) ?? 0;
  }
  drafts = new Map<string, number>();
  async claimDraftSlot(day: string, _userId: string, max: number) {
    const n = this.drafts.get(day) ?? 0;
    if (n >= max) return false;
    this.drafts.set(day, n + 1);
    return true;
  }
  async appendAudit(e: AuditEntry) {
    this.audit.push(e);
    // Audit lines carry ids, hashes and outcomes only: no content, tokens or email.
    console.log("agents-audit", JSON.stringify(e));
  }
}

/**
 * TESTS ONLY. One in-memory state per process. realDeps() never uses it: deployed functions
 * use the durable Supabase store below, or fail closed when it is not configured.
 */
export const memoryState = new MemoryState();

/** True when the durable store can be reached (Supabase URL + publishable key are set). */
export function durableStateConfigured(env: Env): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);
}

/**
 * Wire the real adapters for one request. The console state is the durable Supabase store
 * (migration 20261210000400), reached with the caller's OWN access token so RLS applies
 * (super admin only, D23: no privileged key). Separate functions and cold starts therefore
 * share one store, and every claim or status change is atomic in Postgres. When Supabase is
 * not configured the state fails closed: every state call throws, and the handlers below
 * return 503 "Needs account" before doing any work.
 */
export async function realDeps(req?: Request): Promise<import("./console-core.mts").ConsoleDeps> {
  const { verifyUser } = await import("./auth.mts");
  const { makeSupabaseConsoleState, failClosedState } = await import("./console-state-supabase.mts");
  const env: Env = process.env;
  const token = req?.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const state = durableStateConfigured(env) && token
    ? makeSupabaseConsoleState({ fetch, url: env.SUPABASE_URL!, publishableKey: env.SUPABASE_PUBLISHABLE_KEY!, accessToken: token })
    : failClosedState();
  return {
    verifyUser,
    github: makeGitHub(env),
    anthropic: makeAnthropic(env),
    netlify: makeNetlify(env),
    state,
    repo: makeRepoFiles(),
    env,
    now: () => Date.now(),
  };
}

/**
 * Run a console handler with per-request real deps. If the durable state is unavailable
 * (not configured, unreachable or refused), answer 503 "Needs account" and do nothing else.
 * Authentication still runs first inside the handler, so an anonymous caller gets 401.
 */
export async function runConsole(
  handler: (req: Request, deps: import("./console-core.mts").ConsoleDeps) => Promise<Response>,
  req: Request,
): Promise<Response> {
  const { StateUnavailableError } = await import("./console-state-supabase.mts");
  try {
    return await handler(req, await realDeps(req));
  } catch (err) {
    if (err instanceof StateUnavailableError) {
      return new Response(
        JSON.stringify({ error: "The Agents console store is not set up yet", code: "needs_account", label: "Needs account" }),
        { status: 503, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } },
      );
    }
    return new Response(JSON.stringify({ error: "Internal error", code: "internal" }), {
      status: 500,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }
}
