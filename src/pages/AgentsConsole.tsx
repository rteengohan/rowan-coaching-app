import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider.tsx";
import { Button, Card, Field, StatusBadge } from "../ui/index.ts";
import type { StatusLabel } from "../domain/types.ts";

/*
 * Agents console (class flow, D16 + D26). Owner: Arlo.
 * Routed at /agents behind <RequireAuth requireSuperAdmin>. The browser is never trusted:
 * every check (super admin, path, schema, diff hash, file version, rate limit, idempotency)
 * runs again on the server. This page never sends client data to an agent (D27).
 */

type Agent = { id: string; name: string; personality: string; model: string; skills: string[]; knowledgeCount: number; canDraft: boolean };
type ListResponse = {
  agents: Agent[];
  target: { path: string; sha: string; content: string } | null;
  allowedPath: string;
  capabilities: { readFile: StatusLabel; agentDraft: StatusLabel; commit: StatusLabel; deployStatus: StatusLabel };
  limits: {
    proposalsPerHour: number;
    approvalsPerHour: number;
    dailySpendCapUsd: number;
    draftsPerDay: number;
    draftMaxOutputTokens: number;
    instructionMaxChars: number;
  };
};
type DiffLine = { op: "same" | "add" | "del"; text: string };
type Proposal = { id: string; path: string; baseSha: string; diff: DiffLine[]; diffHash: string; agentId: string | null; source: string; status: string };
type ApiError = { error: string; code: string; label?: StatusLabel; details?: string[] };
type Deploy = { state: "live" | "pending" | "unverified"; url?: string; servedCommit?: string; commit?: string; label?: StatusLabel };
type ApproveResult = { status: string; path?: string; commitSha: string; commitUrl?: string | null; diffHash?: string };

const copy = {
  title: "Agents console",
  intro: "Propose a change to the weekly check-in questions, review the diff, then approve once. The server rechecks everything before it commits to main.",
  team: "The team",
  file: "File the console may change",
  manualLabel: "Edit the JSON (manual proposal, no AI, no cost)",
  instructionLabel: "Instruction for the agent",
  instructionHint: "Describe the change only. Never include client names, messages, emails or phone numbers.",
  create: "Create proposal",
  draft: (n: string) => `Ask ${n} to draft`,
  diff: "Proposed diff",
  approve: "Approve and commit to main",
  reject: "Reject",
  confirm: "Commit this change directly to main? Netlify will run a production deploy. This is your one approval.",
  rollback: "Rollback: use Netlify instant rollback to the previous production deploy, then propose a revert through this console.",
};

const DEPLOY_TEXT: Record<Deploy["state"], string> = {
  pending: "Pending: production does not serve this commit yet (tests run in the production build first)",
  live: "Live: the production site's build stamp matches this exact commit",
  unverified: "Unverified: the production build stamp could not be read. This is not shown as live.",
};
const POLL_LIMIT = 60; // 60 checks, 5 seconds apart

/** A plain-text record of the change the owner can copy into their report. */
function changeRecord(p: Proposal, r: ApproveResult, d: Deploy | null): string {
  const diff = p.diff.map((l) => `${l.op === "add" ? "+" : l.op === "del" ? "-" : " "} ${l.text}`).join("\n");
  return [
    `File: ${p.path}`,
    `Source: ${p.source}${p.agentId ? ` (${p.agentId})` : ""}`,
    `Diff hash: ${p.diffHash}`,
    `Commit: ${r.commitSha}`,
    r.commitUrl ? `Commit link: ${r.commitUrl}` : "",
    `Production check: ${d ? d.state : "pending"}${d?.servedCommit ? ` (serving ${d.servedCommit})` : ""}`,
    "",
    diff,
  ].filter((x, i) => x !== "" || i > 5).join("\n");
}

function newKey(): string {
  return crypto.randomUUID();
}

export function AgentsConsole() {
  const auth = useAuth();
  const [list, setList] = useState<ListResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [agentId, setAgentId] = useState<string>("");
  const [text, setText] = useState("");
  const [instruction, setInstruction] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [idemKey, setIdemKey] = useState<string>("");
  const [result, setResult] = useState<ApproveResult | null>(null);
  const [pollEnded, setPollEnded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deploy, setDeploy] = useState<Deploy | null>(null);
  const pollRef = useRef<number | null>(null);

  const api = useCallback(
    async <T,>(path: string, init: { method?: "GET" | "POST"; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> => {
      const token = await auth.getAccessToken();
      if (!token) throw { error: "Sign-in required", code: "unauthorized" } satisfies ApiError;
      const r = await fetch(`/api/agents/${path}`, {
        method: init.method ?? "GET",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      });
      const j = (await r.json().catch(() => ({ error: "Unexpected response", code: "bad_response" }))) as T | ApiError;
      if (!r.ok) throw j as ApiError;
      return j as T;
    },
    [auth],
  );

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(typeof e === "object" && e !== null && "error" in e ? (e as ApiError) : { error: "Network error", code: "network" });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void run(async () => {
      const l = await api<ListResponse>("list");
      setList(l);
      setText(l.target?.content ?? "");
      setAgentId(l.agents[0]?.id ?? "");
    });
    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
    };
  }, []);

  const agent = list?.agents.find((a) => a.id === agentId) ?? null;

  const created = (p: Proposal) => {
    setProposal(p);
    setIdemKey(newKey()); // one key per proposal: a double tap or retry reuses it
    setResult(null);
    setDeploy(null);
  };

  const proposeManual = () =>
    run(async () => created((await api<{ proposal: Proposal }>("propose", { method: "POST", body: { source: "manual", content: text } })).proposal));
  const proposeAgent = () =>
    run(async () =>
      created((await api<{ proposal: Proposal }>("propose", { method: "POST", body: { source: "agent", agentId, instruction } })).proposal),
    );
  const reject = () =>
    run(async () => {
      if (!proposal) return;
      await api("reject", { method: "POST", body: { proposalId: proposal.id } });
      setProposal({ ...proposal, status: "rejected" });
    });

  const pollDeploy = (sha: string) => {
    let tries = 0;
    setPollEnded(false);
    const stop = () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
      pollRef.current = null;
      setPollEnded(true);
    };
    const tick = async () => {
      tries++;
      try {
        const d = await api<Deploy>(`deploy-status?commit=${sha}`);
        setDeploy(d);
        if (d.state === "live") stop();
      } catch {
        setDeploy({ state: "unverified" });
      }
      if (tries >= POLL_LIMIT) stop();
    };
    void tick();
    pollRef.current = window.setInterval(() => void tick(), 5000);
  };

  const approve = () => {
    if (!proposal || !window.confirm(copy.confirm)) return;
    void run(async () => {
      const r = await api<ApproveResult>("approve", {
        method: "POST",
        body: { proposalId: proposal.id, diffHash: proposal.diffHash },
        headers: { "idempotency-key": idemKey },
      });
      setResult(r);
      setProposal({ ...proposal, status: "committed" });
      pollDeploy(r.commitSha);
    });
  };

  return (
    <div className="page stack">
      <h1>{copy.title}</h1>
      <p>{copy.intro}</p>
      <p className="muted">Signed in as the super admin. This flag grants no client data.</p>

      {error ? (
        <div role="alert" className="card glass">
          <p>
            <strong>Not done:</strong> {error.error} <span className="muted">({error.code})</span>
          </p>
          {error.label ? <StatusBadge label={error.label} /> : null}
          {error.details ? (
            <ul>
              {error.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {list ? (
        <>
          <Card title={copy.team}>
            <div className="cluster" aria-label="Capabilities">
              <span>Read file</span> <StatusBadge label={list.capabilities.readFile} />
              <span>Agent drafts</span> <StatusBadge label={list.capabilities.agentDraft} />
              <span>Commit to main</span> <StatusBadge label={list.capabilities.commit} />
              <span>Deploy status</span> <StatusBadge label={list.capabilities.deployStatus} />
            </div>
            <fieldset className="stack-sm">
              <legend>Pick an agent</legend>
              {list.agents.map((a) => (
                <label key={a.id} className="cluster">
                  <input type="radio" name="agent" value={a.id} checked={a.id === agentId} onChange={() => setAgentId(a.id)} />
                  <span>
                    <strong>{a.name}</strong> ({a.id}) · model {a.model} · {a.skills.length} skills · {a.knowledgeCount} knowledge files
                    <br />
                    <span className="muted">{a.personality}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </Card>

          <Card title={copy.file}>
            <p>
              <code>{list.allowedPath}</code>
              {list.target ? <span className="muted"> · version {list.target.sha.slice(0, 7)}</span> : null}
            </p>
            {list.target ? null : <StatusBadge label="Needs account" />}
            <Field label={copy.manualLabel}>
              <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </Field>
            <div className="cluster">
              <Button variant="primary" onClick={proposeManual} disabled={busy || !list.target}>
                {copy.create}
              </Button>
            </div>
            <Field label={copy.instructionLabel} hint={copy.instructionHint}>
              <textarea rows={3} value={instruction} onChange={(e) => setInstruction(e.target.value)} maxLength={list.limits.instructionMaxChars} />
            </Field>
            <div className="cluster">
              <Button onClick={proposeAgent} disabled={busy || !agent?.canDraft || instruction.trim().length === 0}>
                {copy.draft(agent?.name ?? "agent")}
              </Button>
              {agent?.canDraft ? null : <StatusBadge label="Needs account" />}
            </div>
            <p className="muted">
              Drafting runs only when you press the button, through the Netlify AI Gateway on this site (included Netlify AI credits, no
              personal Anthropic key). Each agent uses the class model set for its own family ({agent ? `${agent.name}: ${agent.model}` : "opus, sonnet or haiku"}),
              with no extended thinking. Class limit: {list.limits.draftsPerDay} agent draft attempts per day in total, counted before the
              call. A failed attempt (an error, a refusal or an invalid file) still counts, and nothing is retried automatically. Each
              attempt is limited to{" "}
              {list.limits.draftMaxOutputTokens} output tokens and an instruction of at most {list.limits.instructionMaxChars} characters;
              drafts also stop at an estimated USD {list.limits.dailySpendCapUsd.toFixed(2)} per day. Manual proposals, rejection and
              approval are never blocked by the draft limit. Also: {list.limits.proposalsPerHour} proposals and{" "}
              {list.limits.approvalsPerHour} approvals per hour.
            </p>
          </Card>
        </>
      ) : busy ? (
        <p aria-live="polite">Loading the team…</p>
      ) : null}

      {proposal ? (
        <Card title={copy.diff}>
          <p>
            Status: <strong>{proposal.status}</strong> · source {proposal.source}
            {proposal.agentId ? ` (${proposal.agentId})` : ""} · diff hash <code>{proposal.diffHash.slice(0, 12)}</code>
          </p>
          <ol className="diff" aria-label="Line diff" style={{ listStyle: "none", padding: 0, fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
            {proposal.diff.map((l, i) => (
              <li key={i} className={`diff__${l.op}`}>
                <span aria-hidden="true">{l.op === "add" ? "+ " : l.op === "del" ? "- " : "  "}</span>
                <span className="visually-hidden">{l.op === "add" ? "Added: " : l.op === "del" ? "Removed: " : "Unchanged: "}</span>
                {l.op === "same" ? l.text : <strong>{l.text}</strong>}
              </li>
            ))}
          </ol>
          <p className="muted">Tests run in the production build; a failing test fails the deploy. {copy.rollback}</p>
          {proposal.status === "pending" ? (
            <div className="cluster">
              <Button variant="primary" onClick={approve} disabled={busy}>
                {copy.approve}
              </Button>
              <Button variant="danger" onClick={reject} disabled={busy}>
                {copy.reject}
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {result && proposal ? (
        <Card title="Commit and deploy">
          <p aria-live="polite">
            Committed to main: <code>{result.commitSha}</code>
            {result.commitUrl ? (
              <>
                {" · "}
                <a href={result.commitUrl} target="_blank" rel="noopener noreferrer">
                  view the commit on GitHub (opens in a new tab)
                </a>
              </>
            ) : null}
          </p>
          <p aria-live="polite" data-testid="deploy-state">
            {DEPLOY_TEXT[deploy?.state ?? "pending"]}
            {deploy?.servedCommit && deploy.state !== "live" ? (
              <>
                {" "}
                (production currently serves <code>{deploy.servedCommit.slice(0, 12)}</code>)
              </>
            ) : null}
            {pollEnded && deploy?.state !== "live" ? " Checking stopped after 5 minutes; reload to check again." : null}
            {deploy?.state === "live" && deploy.url ? (
              <>
                {" · "}
                <a href={deploy.url}>open production</a>
              </>
            ) : null}
          </p>
          {deploy?.state === "live" ? <StatusBadge label="Live" /> : null}
          <Field label="Change record (copy this into your report)">
            <textarea readOnly rows={8} value={changeRecord(proposal, result, deploy)} data-testid="change-record" />
          </Field>
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(changeRecord(proposal, result, deploy))
                .then(() => setCopied(true))
                .catch(() => setCopied(false));
            }}
          >
            {copied ? "Copied" : "Copy the change record"}
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
