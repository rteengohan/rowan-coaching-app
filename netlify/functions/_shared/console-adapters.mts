/*
 * Real adapters for the Agents console. Owner: Arlo. Reviewers: Ines, Vera.
 *
 * Secrets are read from process.env inside functions only (Rowan enters them in Netlify,
 * Functions scope, marked secret). Nothing here logs headers, tokens or file contents.
 * Unit tests never import this file: they inject fakes into console-core.mts.
 */
import fs from "node:fs/promises";
import path from "node:path";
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

export function makeGitHub(env: Env, f: typeof fetch = fetch): GitHubPort {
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
      const j = (await r.json()) as { commit?: { sha?: string } };
      return j.commit?.sha ? { ok: true, commitSha: j.commit.sha } : { ok: false, reason: "error", status: r.status };
    },
  };
}

/* ------------------------------------------------------------------ Anthropic Messages API */

export function makeAnthropic(env: Env, f: typeof fetch = fetch): AnthropicPort {
  return {
    async complete({ model, system, user, schema, maxTokens }): Promise<AnthropicResult> {
      const key = env.ANTHROPIC_API_KEY;
      if (!key) return { ok: false, reason: "error" };
      // No sampling parameters; structured output via output_config.format (knowledge/agent-console-engineer/docs).
      const r = await f("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": env.ANTHROPIC_VERSION || "2026-10-21" },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: "user", content: user }],
          output_config: { format: { type: "json_schema", schema } },
        }),
      });
      if (!r.ok) return { ok: false, reason: "error" };
      const j = (await r.json()) as {
        stop_reason?: string;
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const inputTokens = j.usage?.input_tokens ?? 0;
      const outputTokens = j.usage?.output_tokens ?? 0;
      if (j.stop_reason === "refusal") return { ok: false, reason: "refusal", inputTokens, outputTokens };
      if (j.stop_reason === "max_tokens") return { ok: false, reason: "max_tokens", inputTokens, outputTokens };
      const text = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
      return text ? { ok: true, text, inputTokens, outputTokens } : { ok: false, reason: "error", inputTokens, outputTokens };
    },
  };
}

/* ------------------------------------------------------------------ Netlify deploys API */

export function makeNetlify(env: Env, f: typeof fetch = fetch): NetlifyPort {
  return {
    async latestDeploy(commitSha): Promise<DeployInfo> {
      const site = env.NETLIFY_SITE_ID ?? "";
      const r = await f(`https://api.netlify.com/api/v1/sites/${encodeURIComponent(site)}/deploys?per_page=20`, {
        headers: { authorization: `Bearer ${env.NETLIFY_AUTH_TOKEN ?? ""}` },
      });
      if (!r.ok) throw new Error(`netlify ${r.status}`);
      const list = (await r.json()) as Array<{ id?: string; commit_ref?: string; context?: string; state?: string; ssl_url?: string; deploy_ssl_url?: string }>;
      const d = list.find((x) => x.commit_ref === commitSha && x.context === "production");
      if (!d) return { state: "pending" };
      const state: DeployInfo["state"] = d.state === "ready" ? "live" : d.state === "error" ? "deploy_failed" : "building";
      const url = d.ssl_url ?? d.deploy_ssl_url;
      return { state, ...(url ? { url } : {}), ...(d.id ? { deployId: d.id } : {}) };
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
    this.proposals.set(p.id, structuredClone(p));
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
  async appendAudit(e: AuditEntry) {
    this.audit.push(e);
    // Audit lines carry ids, hashes and outcomes only: no content, tokens or email.
    console.log("agents-audit", JSON.stringify(e));
  }
}

/** One state per process (shared by the five functions only when they share a process, i.e. locally). */
export const memoryState = new MemoryState();

/** Wire the real adapters for a function invocation. Env is read at call time, inside the function. */
export async function realDeps(): Promise<import("./console-core.mts").ConsoleDeps> {
  const { verifyUser } = await import("./auth.mts");
  const env: Env = process.env;
  return {
    verifyUser,
    github: makeGitHub(env),
    anthropic: makeAnthropic(env),
    netlify: makeNetlify(env),
    state: memoryState,
    repo: makeRepoFiles(),
    env,
    now: () => Date.now(),
  };
}
