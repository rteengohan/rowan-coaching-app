/*
 * Agents console core (class flow, D16 + D26). Owner: Arlo. Reviewers: Ines, Vera.
 *
 * Pure, dependency-injected handlers. Nothing here reads the process environment or the network:
 * every effect goes through `deps`, so unit tests run with fakes only.
 *
 * Flow: the single super admin proposes a change to the ONE allowlisted content file,
 * sees the diff, approves once. The approve handler rechecks, in order, and commits nothing
 * on the first failure: authorization -> idempotency replay -> proposal + creator -> status
 * -> diff hash -> path + schema -> rate limit -> spend cap -> expected file version (blob sha)
 * -> one putFile on main (the contents API refuses a mismatched sha, so it never overwrites).
 *
 * Data boundary (D27): the agent prompt contains repo files only (agent definition, skills,
 * knowledge file names, the public content file) plus the super admin's instruction, which is
 * screened for email addresses and phone numbers. No client data, no secrets.
 */
import { createHash } from "node:crypto";
import type { VerifiedUser, VerifyUser } from "./contracts.ts";

/* ------------------------------------------------------------------ types */

export type StatusLabel = "Live" | "Sandbox/Test" | "Needs account" | "Needs device test" | "Needs owner approval";

export type DiffLine = { op: "same" | "add" | "del"; text: string };

export type ProposalStatus = "pending" | "approving" | "committed" | "rejected" | "stale";

export type Proposal = {
  id: string;
  path: string;
  baseSha: string; // blob sha of the file when the proposal was made (the expected file version)
  before: string;
  after: string;
  diff: DiffLine[];
  diffHash: string; // sha256 hex of the exact after-content
  agentId: string | null; // null for a manual proposal
  source: "manual" | "agent";
  createdBy: string;
  createdAt: string;
  status: ProposalStatus;
  commitSha?: string;
};

export type AuditEntry = {
  at: string;
  userId: string;
  action: "propose" | "approve" | "reject";
  outcome: string; // "ok" or the refusal code
  proposalId?: string;
  diffHash?: string;
  baseSha?: string;
  commitSha?: string;
};

export type IdemRecord =
  | { state: "in_progress"; userId: string; proposalId: string }
  | { state: "done"; userId: string; proposalId: string; status: number; body: unknown };

/** Storage for proposals, idempotency keys, rate-limit events, spend and audit. Async so a
 * durable store (Netlify Blobs or a Supabase table, Decision for Rowan) can replace the Map. */
export interface ConsoleState {
  getProposal(id: string): Promise<Proposal | null>;
  /** Create a new proposal. Must fail (throw) if the id already exists. */
  putProposal(p: Proposal): Promise<void>;
  /**
   * Atomic compare-and-set: store `next` only if the stored status is still `from`.
   * Returns false when another request changed it first. Every status change after
   * creation goes through this, so two approvals of one proposal can never both commit.
   */
  transitionProposal(id: string, from: ProposalStatus, next: Proposal): Promise<boolean>;
  /** Atomically claim a key. Returns null if claimed now, else the existing record. */
  claimIdempotency(key: string, rec: IdemRecord): Promise<IdemRecord | null>;
  setIdempotency(key: string, rec: IdemRecord): Promise<void>;
  releaseIdempotency(key: string): Promise<void>;
  recordEvent(kind: "propose" | "approve", userId: string, atMs: number): Promise<void>;
  countEvents(kind: "propose" | "approve", userId: string, sinceMs: number): Promise<number>;
  addSpend(day: string, usd: number): Promise<void>;
  /**
   * Atomically take one of `max` draft slots for `day` (shared by every user). Returns false
   * when all are taken. Taken before any paid call, so concurrent drafts cannot exceed `max`.
   */
  claimDraftSlot(day: string, userId: string, max: number): Promise<boolean>;
  getSpend(day: string): Promise<number>;
  appendAudit(e: AuditEntry): Promise<void>;
}

export type GitHubFile = { sha: string; content: string };
export type PutResult = { ok: true; commitSha: string } | { ok: false; reason: "conflict" | "error"; status?: number };

export interface GitHubPort {
  /** True when a write token is configured. Reads may work without it (public repo). */
  canWrite(): boolean;
  getFile(branch: "main", path: string): Promise<GitHubFile | null>;
  /** Contents API update on `branch`. `sha` is the expected blob sha; a mismatch must return conflict. */
  putFile(args: { branch: "main"; path: string; content: string; sha: string; message: string }): Promise<PutResult>;
}

export type AnthropicResult =
  | { ok: true; text: string; inputTokens: number; outputTokens: number }
  | { ok: false; reason: "refusal" | "max_tokens" | "error"; inputTokens?: number; outputTokens?: number };

export interface AnthropicPort {
  /** True only when the Netlify AI Gateway credentials and a trusted gateway base URL are present. */
  available(): boolean;
  /** Map an agent's model alias (opus / sonnet / haiku) to a gateway model id, or null. */
  resolveModel(alias: string): Promise<string | null>;
  complete(args: { model: string; system: string; user: string; schema: object; maxTokens: number }): Promise<AnthropicResult>;
}

/**
 * Production deploy check against the public build stamp. "live" ONLY when the production
 * site serves exactly the approved commit; an older stamp is "pending"; any error or timeout
 * is "unverified". Never "live" by default.
 */
export type DeployInfo = { state: "live" | "pending" | "unverified"; url: string; servedCommit?: string };

export interface NetlifyPort {
  checkProduction(commitSha: string): Promise<DeployInfo>;
}

/** Read-only access to repo files (agent definitions, skills, knowledge). Paths are repo-relative. */
export interface RepoFiles {
  readText(rel: string): Promise<string | null>;
  listDir(rel: string, recursive?: boolean): Promise<string[]>;
}

export type Env = Readonly<Record<string, string | undefined>>;

export type ConsoleDeps = {
  verifyUser: VerifyUser;
  github: GitHubPort;
  anthropic: AnthropicPort;
  netlify: NetlifyPort;
  state: ConsoleState;
  repo: RepoFiles;
  env: Env;
  now: () => number;
};

/* ------------------------------------------------------------------ constants */

export const ALLOWED_PATH = "content/checkin-questions.json";
/** Exact allowlist: path -> allowed actions. Adding an entry is a human change reviewed by Ines and Vera. */
export const ALLOWLIST: ReadonlyMap<string, { actions: readonly ["update"]; validate: (c: string) => string[] }> = new Map([
  [ALLOWED_PATH, { actions: ["update"] as const, validate: validateCheckinQuestions }],
]);

export const LIMITS = {
  proposalsPerHour: 20,
  approvalsPerHour: 5,
  maxBodyBytes: 64 * 1024,
  maxFileBytes: 16 * 1024,
  maxInstructionChars: 600,
  agentMaxTokens: 1500,
  /** Upper bound on the system prompt (agent body + skills + knowledge list), in characters. */
  maxSystemChars: 24_000,
  /** Class limit: owner draft attempts per UTC day, across all users, counted before the call. */
  draftsPerDay: 2,
  defaultDailySpendCapUsd: 1,
  // Conservative per-million-token estimates used only for the spend cap. Override with env.
  defaultPriceInPerMTok: 5,
  defaultPriceOutPerMTok: 25,
};

const HOUR = 3600_000;

/* ------------------------------------------------------------------ helpers */

type ErrBody = { error: string; code: string; label?: StatusLabel };

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
function fail(status: number, code: string, error: string, label?: StatusLabel): Response {
  const b: ErrBody = { error, code };
  if (label) b.label = label;
  const r = respond(b, status);
  if (status === 401) r.headers.set("www-authenticate", "Bearer");
  return r;
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

const isPlain = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const cpLen = (s: string) => [...s].length; // JSON Schema counts code points

/** Fail closed: 401 without a verified user, 403 without the super-admin flag (strict boolean). */
async function requireSuperAdmin(req: Request, deps: ConsoleDeps): Promise<VerifiedUser | Response> {
  let user: VerifiedUser | null = null;
  try {
    user = await deps.verifyUser(req);
  } catch {
    user = null;
  }
  if (!user || typeof user.userId !== "string" || user.userId.length === 0) return fail(401, "unauthorized", "Sign-in required");
  if (user.isSuperAdmin !== true) return fail(403, "forbidden", "Only the super admin can use the Agents console");
  return user;
}

async function readJson(req: Request): Promise<Record<string, unknown> | Response> {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > LIMITS.maxBodyBytes) return fail(413, "too_large", "Request body too large");
  try {
    const v: unknown = JSON.parse(text);
    return isPlain(v) ? v : fail(400, "bad_request", "Body must be a JSON object");
  } catch {
    return fail(400, "bad_request", "Body must be JSON");
  }
}

function method(req: Request, allowed: "GET" | "POST"): Response | null {
  return req.method === allowed ? null : fail(405, "method_not_allowed", `Use ${allowed}`);
}

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/* ------------------------------------------------------------------ path rules */

/**
 * Canonical exact-path check. Refuses before matching: non-strings, empty, over 200 chars,
 * non-ASCII (lookalike letters), "%" (URL-encoding), backslash, control chars, a leading "/",
 * and "", "." or ".." segments. Then requires an exact, case-sensitive allowlist match, so
 * case variants and lookalikes such as ".bak" are refused too.
 */
export function checkPath(p: unknown): { ok: true; path: string } | { ok: false; reason: string } {
  if (typeof p !== "string" || p.length === 0 || p.length > 200) return { ok: false, reason: "path missing or too long" };
  if (/[^\x20-\x7e]/.test(p)) return { ok: false, reason: "path has non-ASCII or control characters" };
  if (p.includes("%")) return { ok: false, reason: "URL-encoded path" };
  if (p.includes("\\")) return { ok: false, reason: "backslash in path" };
  if (p.startsWith("/")) return { ok: false, reason: "absolute path" };
  if (p.split("/").some((s) => s === "" || s === "." || s === "..")) return { ok: false, reason: "non-canonical path segment" };
  if (!ALLOWLIST.has(p)) return { ok: false, reason: "path not in the allowlist" };
  return { ok: true, path: p };
}

/* ------------------------------------------------------------------ content schema */

const ID_RE = /^[a-z][a-z0-9-]{0,31}$/;
const Q_KEYS = new Set(["id", "prompt", "hint", "maxLength"]);

/**
 * Hand-written validator for content/checkin-questions.schema.json (no new dependency):
 * {version: 1, questions: 1..6 items of {id, prompt, hint?, maxLength}}, no extra keys,
 * plus unique ids (which JSON Schema cannot express). Returns a list of errors.
 */
export function validateCheckinQuestions(content: string): string[] {
  if (typeof content !== "string") return ["content must be a string"];
  if (new TextEncoder().encode(content).length > LIMITS.maxFileBytes) return [`file larger than ${LIMITS.maxFileBytes} bytes`];
  let v: unknown;
  try {
    v = JSON.parse(content);
  } catch {
    return ["not valid JSON"];
  }
  if (!isPlain(v)) return ["top level must be an object"];
  const errors: string[] = [];
  for (const k of Object.keys(v)) if (k !== "version" && k !== "questions") errors.push(`unexpected key "${k}"`);
  if (v.version !== 1) errors.push("version must be 1");
  const qs = v.questions;
  if (!Array.isArray(qs)) return [...errors, "questions must be an array"];
  if (qs.length < 1 || qs.length > 6) errors.push(`questions must have 1 to 6 items (got ${qs.length})`);
  const seen = new Set<string>();
  qs.forEach((q: unknown, i: number) => {
    if (!isPlain(q)) {
      errors.push(`questions[${i}] must be an object`);
      return;
    }
    for (const k of Object.keys(q)) if (!Q_KEYS.has(k)) errors.push(`questions[${i}] has unexpected key "${k}"`);
    if (typeof q.id !== "string" || !ID_RE.test(q.id)) errors.push(`questions[${i}].id must match ${ID_RE.source}`);
    else if (seen.has(q.id)) errors.push(`questions[${i}].id "${q.id}" is a duplicate`);
    else seen.add(q.id);
    if (typeof q.prompt !== "string" || cpLen(q.prompt) < 1 || cpLen(q.prompt) > 200) errors.push(`questions[${i}].prompt must be 1 to 200 characters`);
    if (q.hint !== undefined && (typeof q.hint !== "string" || cpLen(q.hint) > 200)) errors.push(`questions[${i}].hint must be at most 200 characters`);
    if (typeof q.maxLength !== "number" || !Number.isInteger(q.maxLength) || q.maxLength < 1 || q.maxLength > 1000)
      errors.push(`questions[${i}].maxLength must be an integer from 1 to 1000`);
  });
  return errors;
}

/** The JSON schema sent to Claude as the structured-output format (mirrors the file schema). */
export const CHECKIN_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["version", "questions"],
  properties: {
    version: { type: "integer", enum: [1] },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "prompt", "maxLength"],
        properties: {
          id: { type: "string" },
          prompt: { type: "string" },
          hint: { type: "string" },
          maxLength: { type: "integer" },
        },
      },
    },
  },
} as const;

/** Parse, validate and re-serialise to canonical form (2-space JSON + newline). */
function canonicalContent(raw: string): { ok: true; content: string } | { ok: false; errors: string[] } {
  const errors = validateCheckinQuestions(raw);
  if (errors.length) return { ok: false, errors };
  const content = JSON.stringify(JSON.parse(raw), null, 2) + "\n";
  return { ok: true, content };
}

/* ------------------------------------------------------------------ line diff */

/** LCS line diff. Small inputs only (the content file is capped at 16 KB). */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ op: "same", text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ op: "del", text: a[i++]! });
    else out.push({ op: "add", text: b[j++]! });
  }
  while (i < n) out.push({ op: "del", text: a[i++]! });
  while (j < m) out.push({ op: "add", text: b[j++]! });
  return out;
}

/* ------------------------------------------------------------------ agent files */

export type AgentSummary = {
  id: string;
  name: string; // display first name, e.g. "Arlo"
  personality: string;
  model: string; // alias from frontmatter (opus / sonnet / haiku)
  skills: string[];
  knowledgeFiles: string[];
  knowledgeCount: number;
};

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

type Frontmatter = { name?: string; description?: string; model?: string; skills: string[]; body: string };

export function parseAgentFile(text: string): Frontmatter {
  const fm: Frontmatter = { skills: [], body: text };
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return fm;
  fm.body = m[2] ?? "";
  let listKey: string | null = null;
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const item = /^\s+-\s+(.+)$/.exec(line);
    if (item && listKey === "skills") {
      fm.skills.push(item[1]!.trim().replace(/^["']|["']$/g, ""));
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1]!;
    let val = kv[2]!.trim();
    listKey = val === "" ? key : null;
    if (/^".*"$/.test(val)) {
      try {
        val = JSON.parse(val) as string;
      } catch {
        val = val.slice(1, -1);
      }
    } else if (/^'.*'$/.test(val)) val = val.slice(1, -1);
    if (key === "name") fm.name = val;
    else if (key === "description") fm.description = val;
    else if (key === "model") fm.model = val;
  }
  return fm;
}

function personalityOf(fm: Frontmatter): string {
  const p = /\*\*Personality:\*\*\s*(.+)/.exec(fm.body);
  if (p) return p[1]!.trim();
  const d = fm.description ?? "";
  const dash = d.split(/\s+[—-]\s+/);
  if (dash.length > 1) return dash.slice(1).join(" - ").trim();
  const para = fm.body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !s.startsWith("#"));
  return para ?? d;
}

function displayName(fm: Frontmatter, id: string): string {
  const d = fm.description ?? "";
  const m = /^([A-Z][\w'-]{0,30})\s+[—-]\s+/.exec(d);
  return m ? m[1]! : (fm.name ?? id);
}

async function loadAgent(repo: RepoFiles, id: string): Promise<(AgentSummary & { body: string }) | null> {
  if (!SAFE_ID.test(id)) return null;
  const text = await repo.readText(`.claude/agents/${id}.md`);
  if (text === null) return null;
  const fm = parseAgentFile(text);
  const knowledgeFiles = (await repo.listDir(`knowledge/${id}`, true)).filter((f) => !f.split("/").some((s) => s.startsWith(".")));
  return {
    id,
    name: displayName(fm, id),
    personality: personalityOf(fm),
    model: fm.model ?? "",
    skills: fm.skills.filter((s) => SAFE_ID.test(s)),
    knowledgeFiles,
    knowledgeCount: knowledgeFiles.length,
    body: fm.body,
  };
}

async function listAgents(repo: RepoFiles): Promise<AgentSummary[]> {
  const files = (await repo.listDir(".claude/agents")).filter((f) => f.endsWith(".md")).sort();
  const out: AgentSummary[] = [];
  for (const f of files) {
    const a = await loadAgent(repo, f.replace(/\.md$/, ""));
    if (a) {
      const { body: _body, ...summary } = a;
      void _body;
      out.push(summary);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ capability gates */

function numEnv(env: Env, name: string, dflt: number): number {
  const v = Number(env[name]);
  return Number.isFinite(v) && v >= 0 && env[name] !== undefined && env[name] !== "" ? v : dflt;
}

function spendCap(env: Env): number {
  return numEnv(env, "AGENT_DAILY_SPEND_CAP_USD", LIMITS.defaultDailySpendCapUsd);
}

/** Screen the free-text instruction so client details never reach Claude (D27). */
function looksLikePersonalData(s: string): boolean {
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(s) || /(?:\+?\d[\s().-]?){9,}/.test(s);
}

/** Clip a prompt part to a character budget (keeps the start, marks the cut). */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[...truncated to stay within the class token budget]`;
}

/** The one production site this console verifies (public build stamp at /version.json). */
export const PRODUCTION_ORIGIN = "https://rowan-coaching-app.netlify.app";

/* ------------------------------------------------------------------ handlers */

/** GET /api/agents/list: the team, the target file and capability labels. No secrets. */
export async function handleList(req: Request, deps: ConsoleDeps): Promise<Response> {
  const user = await requireSuperAdmin(req, deps);
  if (user instanceof Response) return user;
  const bad = method(req, "GET");
  if (bad) return bad;
  const agents = await listAgents(deps.repo);
  let target: { path: string; sha: string; content: string } | null = null;
  try {
    const f = await deps.github.getFile("main", ALLOWED_PATH);
    if (f) target = { path: ALLOWED_PATH, sha: f.sha, content: f.content };
  } catch {
    target = null;
  }
  // No model or gateway call here: the page load never spends anything.
  const draftOn = deps.anthropic.available();
  const label = (ok: boolean): StatusLabel => (ok ? "Live" : "Needs account");
  return respond({
    // canDraft needs the gateway AND a configured model for the agent's family (no network call).
    agents: await Promise.all(agents.map(async (a) => ({ ...a, canDraft: draftOn && (await deps.anthropic.resolveModel(a.model)) !== null }))),
    target,
    allowedPath: ALLOWED_PATH,
    capabilities: {
      readFile: label(target !== null),
      agentDraft: label(draftOn),
      commit: label(deps.github.canWrite()),
      deployStatus: "Live" as StatusLabel, // public build stamp, no token needed
    },
    limits: {
      proposalsPerHour: LIMITS.proposalsPerHour,
      approvalsPerHour: LIMITS.approvalsPerHour,
      dailySpendCapUsd: spendCap(deps.env),
      draftsPerDay: LIMITS.draftsPerDay,
      draftMaxOutputTokens: LIMITS.agentMaxTokens,
      instructionMaxChars: LIMITS.maxInstructionChars,
    },
  });
}

/** POST /api/agents/propose: {source:'manual', content} or {source:'agent', agentId, instruction}, optional path. */
export async function handlePropose(req: Request, deps: ConsoleDeps): Promise<Response> {
  const user = await requireSuperAdmin(req, deps);
  if (user instanceof Response) return user;
  const bad = method(req, "POST");
  if (bad) return bad;
  const body = await readJson(req);
  if (body instanceof Response) return body;

  const pc = checkPath(body.path ?? ALLOWED_PATH);
  if (!pc.ok) return fail(400, "path_not_allowed", `Refused: ${pc.reason}`);
  const source = body.source;
  if (source !== "manual" && source !== "agent") return fail(400, "bad_request", 'source must be "manual" or "agent"');

  const nowMs = deps.now();
  const audit = (outcome: string, extra: Partial<AuditEntry> = {}) =>
    deps.state.appendAudit({ at: new Date(nowMs).toISOString(), userId: user.userId, action: "propose", outcome, ...extra });

  // Paid gate first, so a disabled agent call never touches anything else.
  let agent: Awaited<ReturnType<typeof loadAgent>> = null;
  let model: string | null = null;
  if (source === "agent") {
    if (typeof body.agentId !== "string") return fail(400, "bad_request", "agentId is required");
    agent = await loadAgent(deps.repo, body.agentId);
    if (!agent) return fail(404, "unknown_agent", "No such agent");
    if (!deps.anthropic.available())
      return fail(403, "needs_account", "Agent drafting is off: the Netlify AI Gateway is not available to this function", "Needs account");
    if (typeof body.instruction !== "string" || body.instruction.trim().length === 0 || body.instruction.length > LIMITS.maxInstructionChars)
      return fail(400, "bad_request", `instruction must be 1 to ${LIMITS.maxInstructionChars} characters`);
    if (looksLikePersonalData(body.instruction)) {
      await audit("personal_data_refused");
      return fail(400, "personal_data", "Remove email addresses and phone numbers: client data never goes to an agent");
    }
  } else if (typeof body.content !== "string") return fail(400, "bad_request", "content is required for a manual proposal");

  if ((await deps.state.countEvents("propose", user.userId, nowMs - HOUR)) >= LIMITS.proposalsPerHour) {
    await audit("rate_limited");
    return fail(429, "rate_limited", `Limit: ${LIMITS.proposalsPerHour} proposals per hour`);
  }
  const day = dayOf(nowMs);
  if (source === "agent" && (await deps.state.getSpend(day)) >= spendCap(deps.env)) {
    await audit("spend_cap");
    return fail(429, "spend_cap", "The daily spend cap for agent drafts is reached", "Needs owner approval");
  }
  if (source === "agent" && agent) {
    model = await deps.anthropic.resolveModel(agent.model);
    if (!model) {
      await audit("model_unavailable");
      return fail(503, "model_unavailable", `No class model is configured for the "${agent.model}" family. Nothing was charged and no draft attempt was used.`, "Needs account");
    }
    // Take a daily draft slot BEFORE the paid call; concurrent requests cannot exceed the limit.
    if (!(await deps.state.claimDraftSlot(day, user.userId, LIMITS.draftsPerDay))) {
      await audit("draft_limit");
      return fail(429, "draft_limit", `The class limit of ${LIMITS.draftsPerDay} agent drafts per day is reached. Manual proposals and approvals still work.`);
    }
  }
  await deps.state.recordEvent("propose", user.userId, nowMs);

  const current = await deps.github.getFile("main", pc.path);
  if (!current) return fail(503, "needs_account", "Could not read the current file from GitHub", "Needs account");

  let raw: string;
  if (source === "agent" && agent && model) {
    const skillDocs: string[] = [];
    for (const s of agent.skills) {
      const t = await deps.repo.readText(`.claude/skills/${s}/SKILL.md`);
      if (t) skillDocs.push(`## Skill: ${s}\n${t}`);
    }
    const system = clip([
      agent.body,
      ...skillDocs,
      `## Your knowledge files\n${agent.knowledgeFiles.map((f) => `- knowledge/${agent.id}/${f}`).join("\n")}`,
      "## Output rule\nCall the write_file tool exactly once with the complete new file. It must match the schema exactly. Do not add anything else.",
    ].join("\n\n"), LIMITS.maxSystemChars);
    const userMsg = `Current ${pc.path}:\n${current.content}\n\nInstruction from the super admin:\n${body.instruction as string}`;
    const r = await deps.anthropic.complete({ model, system, user: userMsg, schema: CHECKIN_OUTPUT_SCHEMA, maxTokens: LIMITS.agentMaxTokens });
    const usd =
      ((r.inputTokens ?? 0) * numEnv(deps.env, "ANTHROPIC_PRICE_IN_PER_MTOK", LIMITS.defaultPriceInPerMTok) +
        (r.outputTokens ?? 0) * numEnv(deps.env, "ANTHROPIC_PRICE_OUT_PER_MTOK", LIMITS.defaultPriceOutPerMTok)) /
      1e6;
    if (usd > 0) await deps.state.addSpend(day, usd);
    if (!r.ok) {
      await audit(`agent_${r.reason}`);
      return fail(502, `agent_${r.reason}`, r.reason === "refusal" ? "The agent declined this request" : "The agent did not return a usable file");
    }
    raw = r.text;
  } else raw = body.content as string;

  const canon = canonicalContent(raw);
  if (!canon.ok) {
    await audit("schema_invalid");
    return respond({ error: "The proposed file does not match the schema", code: "schema_invalid", details: canon.errors }, 422);
  }
  if (canon.content === current.content) return fail(400, "no_change", "The proposal is identical to the current file");

  const p: Proposal = {
    id: crypto.randomUUID(),
    path: pc.path,
    baseSha: current.sha,
    before: current.content,
    after: canon.content,
    diff: lineDiff(current.content, canon.content),
    diffHash: sha256Hex(canon.content),
    agentId: agent?.id ?? null,
    source,
    createdBy: user.userId,
    createdAt: new Date(nowMs).toISOString(),
    status: "pending",
  };
  await deps.state.putProposal(p);
  await audit("ok", { proposalId: p.id, diffHash: p.diffHash, baseSha: p.baseSha });
  return respond({ proposal: publicProposal(p) }, 201);
}

function publicProposal(p: Proposal) {
  const { createdBy: _c, ...rest } = p;
  void _c;
  return rest;
}

/** POST /api/agents/approve: {proposalId, diffHash} + Idempotency-Key header. One commit at most. */
export async function handleApprove(req: Request, deps: ConsoleDeps): Promise<Response> {
  const user = await requireSuperAdmin(req, deps);
  if (user instanceof Response) return user;
  const bad = method(req, "POST");
  if (bad) return bad;
  const key = req.headers.get("idempotency-key") ?? "";
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key)) return fail(400, "idempotency_key_required", "An Idempotency-Key header (16 to 128 safe characters) is required");
  const body = await readJson(req);
  if (body instanceof Response) return body;
  const proposalId = body.proposalId;
  const seenHash = body.diffHash;
  if (typeof proposalId !== "string" || typeof seenHash !== "string") return fail(400, "bad_request", "proposalId and diffHash are required");

  // Idempotency: a replay returns the original result without a second commit.
  const claim = await deps.state.claimIdempotency(key, { state: "in_progress", userId: user.userId, proposalId });
  if (claim) {
    if (claim.userId !== user.userId || claim.proposalId !== proposalId) return fail(422, "idempotency_key_reused", "This Idempotency-Key belongs to another request");
    if (claim.state === "in_progress") return fail(409, "in_progress", "This approval is already being processed");
    return respond(claim.body, claim.status);
  }

  const nowMs = deps.now();
  const at = new Date(nowMs).toISOString();
  let p: Proposal | null = null;
  const refuse = async (status: number, code: string, msg: string, label?: StatusLabel) => {
    await deps.state.releaseIdempotency(key);
    await deps.state.appendAudit({ at, userId: user.userId, action: "approve", outcome: code, proposalId, diffHash: seenHash, ...(p ? { baseSha: p.baseSha } : {}) });
    return fail(status, code, msg, label);
  };

  p = await deps.state.getProposal(proposalId);
  if (!p) return refuse(404, "not_found", "No such proposal");
  if (p.createdBy !== user.userId) return refuse(403, "not_creator", "Only the user who created the proposal can approve it");
  if (p.status !== "pending") return refuse(409, `status_${p.status}`, `The proposal is ${p.status}, not pending`);
  if (seenHash !== p.diffHash || sha256Hex(p.after) !== p.diffHash) return refuse(409, "diff_changed", "The diff changed since you reviewed it: review again");
  const pc = checkPath(p.path);
  if (!pc.ok) return refuse(400, "path_not_allowed", `Refused: ${pc.reason}`);
  const errs = ALLOWLIST.get(pc.path)!.validate(p.after);
  if (errs.length) return refuse(422, "schema_invalid", "The proposed file no longer matches the schema");
  if ((await deps.state.countEvents("approve", user.userId, nowMs - HOUR)) >= LIMITS.approvalsPerHour)
    return refuse(429, "rate_limited", `Limit: ${LIMITS.approvalsPerHour} approvals per hour`);
  await deps.state.recordEvent("approve", user.userId, nowMs);
  // No spend or draft-limit check here: the draft was already paid for, and approving costs nothing.
  if (!deps.github.canWrite()) return refuse(503, "needs_account", "GitHub write access is not configured", "Needs account");

  const current = await deps.github.getFile("main", p.path);
  if (!current || current.sha !== p.baseSha) {
    await deps.state.transitionProposal(p.id, "pending", { ...p, status: "stale" });
    return refuse(409, "stale", "The file changed on main since this proposal: create a new one");
  }

  if (!(await deps.state.transitionProposal(p.id, "pending", { ...p, status: "approving" })))
    return refuse(409, "status_changed", "Another request changed this proposal first: reload it");
  p.status = "approving";
  let put: PutResult;
  try {
    put = await deps.github.putFile({
    branch: "main",
    path: p.path,
    content: p.after,
    sha: p.baseSha,
    message: `content: update ${p.path} via Agents console (${p.source}${p.agentId ? `: ${p.agentId}` : ""}, proposal ${p.id.slice(0, 8)})`,
  });
  } catch {
    // The request failed in flight (network reset or timeout). GitHub may or may not have
    // accepted it, so look before deciding: never leave the proposal stuck in "approving".
    const after = await deps.github.getFile("main", p.path).catch(() => null);
    if (after && after.sha !== p.baseSha && after.content === p.after) {
      put = { ok: true, commitSha: "unknown (recovered after a network error)" };
    } else {
      await deps.state.transitionProposal(p.id, "approving", { ...p, status: "pending" });
      return refuse(502, "github_error", "GitHub did not confirm the commit; nothing was recorded as committed. Try again.");
    }
  }
  if (!put.ok) {
    await deps.state.transitionProposal(p.id, "approving", { ...p, status: put.reason === "conflict" ? "stale" : "pending" });
    return put.reason === "conflict"
      ? refuse(409, "stale", "GitHub refused the update because main changed: create a new proposal")
      : refuse(502, "github_error", "GitHub did not accept the commit; nothing was changed");
  }

  await deps.state.transitionProposal(p.id, "approving", { ...p, status: "committed", commitSha: put.commitSha });
  const commitUrl = /^[0-9a-f]{40}$/.test(put.commitSha) ? `https://github.com/rteengohan/rowan-coaching-app/commit/${put.commitSha}` : null;
  const result = { status: "committed", proposalId: p.id, path: p.path, commitSha: put.commitSha, commitUrl, branch: "main", diffHash: p.diffHash };
  await deps.state.setIdempotency(key, { state: "done", userId: user.userId, proposalId, status: 200, body: result });
  await deps.state.appendAudit({ at, userId: user.userId, action: "approve", outcome: "ok", proposalId, diffHash: p.diffHash, baseSha: p.baseSha, commitSha: put.commitSha });
  return respond(result, 200);
}

/** POST /api/agents/reject: {proposalId}. Marks a pending proposal rejected. */
export async function handleReject(req: Request, deps: ConsoleDeps): Promise<Response> {
  const user = await requireSuperAdmin(req, deps);
  if (user instanceof Response) return user;
  const bad = method(req, "POST");
  if (bad) return bad;
  const body = await readJson(req);
  if (body instanceof Response) return body;
  if (typeof body.proposalId !== "string") return fail(400, "bad_request", "proposalId is required");
  const p = await deps.state.getProposal(body.proposalId);
  if (!p) return fail(404, "not_found", "No such proposal");
  if (p.createdBy !== user.userId) return fail(403, "not_creator", "Only the creator can reject this proposal");
  if (p.status !== "pending") return fail(409, `status_${p.status}`, `The proposal is ${p.status}, not pending`);
  if (!(await deps.state.transitionProposal(p.id, "pending", { ...p, status: "rejected" })))
    return fail(409, "status_changed", "Another request changed this proposal first: reload it");
  await deps.state.appendAudit({ at: new Date(deps.now()).toISOString(), userId: user.userId, action: "reject", outcome: "ok", proposalId: p.id, diffHash: p.diffHash, baseSha: p.baseSha });
  return respond({ status: "rejected", proposalId: p.id });
}

/** GET /api/agents/deploy-status?commit=<40-hex sha>: Netlify production deploy state for a commit. */
export async function handleDeployStatus(req: Request, deps: ConsoleDeps): Promise<Response> {
  const user = await requireSuperAdmin(req, deps);
  if (user instanceof Response) return user;
  const bad = method(req, "GET");
  if (bad) return bad;
  const commit = new URL(req.url).searchParams.get("commit") ?? "";
  if (!/^[0-9a-f]{40}$/.test(commit)) return fail(400, "bad_request", "commit must be a 40-character hex sha");
  let d: DeployInfo;
  try {
    d = await deps.netlify.checkProduction(commit);
  } catch {
    d = { state: "unverified", url: PRODUCTION_ORIGIN };
  }
  return respond({ ...d, commit, label: d.state === "live" ? "Live" : undefined });
}
