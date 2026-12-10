// Durable, shared Agents-console state in Supabase (owner: Arlo; reviewers: Ines, Vera, Odile).
// Schema and RLS: supabase/migrations/20261210000400_agent_console_state.sql.
//
// Every request uses the caller's OWN access token plus the publishable key, so Postgres RLS
// decides access (super admin only). There is no service-role or secret key (D23).
// Atomicity comes from Postgres itself:
//   - putProposal / claimIdempotency are plain INSERTs on a primary key: a duplicate is a 409.
//   - transitionProposal is one UPDATE ... WHERE id = $1 AND status = $from: exactly one caller wins.
//   - rate-limit events and spend are append-only rows, counted or summed per window.
import type { AuditEntry, ConsoleState, IdemRecord, Proposal, ProposalStatus } from "./console-core.mts";

export type SupabaseStateDeps = {
  fetch: typeof fetch;
  url: string;
  publishableKey: string;
  accessToken: string;
};

export class StateUnavailableError extends Error {
  constructor(msg = "Durable console state is not configured") {
    super(msg);
    this.name = "StateUnavailableError";
  }
}

/** Used when Supabase is not configured or the caller sent no token: every call throws. */
export function failClosedState(): ConsoleState {
  const no = async (): Promise<never> => {
    throw new StateUnavailableError();
  };
  return {
    getProposal: no,
    putProposal: no,
    transitionProposal: no,
    claimIdempotency: no,
    setIdempotency: no,
    releaseIdempotency: no,
    recordEvent: no,
    countEvents: no,
    addSpend: no,
    getSpend: no,
    claimDraftSlot: no,
    appendAudit: no,
  };
}

const enc = encodeURIComponent;

export function makeSupabaseConsoleState(d: SupabaseStateDeps): ConsoleState {
  const base = `${d.url.replace(/\/+$/, "")}/rest/v1`;
  const headers = (extra: Record<string, string> = {}): Record<string, string> => ({
    apikey: d.publishableKey,
    authorization: `Bearer ${d.accessToken}`,
    "content-type": "application/json",
    accept: "application/json",
    ...extra,
  });

  async function call(method: string, pathAndQuery: string, body?: unknown, extra?: Record<string, string>): Promise<Response> {
    let res: Response;
    try {
      res = await d.fetch(`${base}/${pathAndQuery}`, {
        method,
        headers: headers(extra),
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new StateUnavailableError("Durable console state did not respond");
    }
    return res;
  }

  async function rows<T>(res: Response): Promise<T[]> {
    if (!res.ok) throw new StateUnavailableError(`Durable console state refused the request (${res.status})`);
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as T[]) : [];
  }

  type IdemRow = { key: string; user_id: string; proposal_id: string; state: "in_progress" | "done"; response_status: number | null; response_body: unknown };
  const toIdem = (r: IdemRow): IdemRecord =>
    r.state === "done"
      ? { state: "done", userId: r.user_id, proposalId: r.proposal_id, status: r.response_status ?? 200, body: r.response_body }
      : { state: "in_progress", userId: r.user_id, proposalId: r.proposal_id };

  return {
    async getProposal(id) {
      const r = await rows<{ data: Proposal }>(await call("GET", `agent_console_proposals?id=eq.${enc(id)}&select=data`));
      return r[0]?.data ?? null;
    },

    async putProposal(p) {
      const res = await call("POST", "agent_console_proposals", { id: p.id, created_by: p.createdBy, status: p.status, data: p }, { prefer: "return=minimal" });
      if (!res.ok) throw new StateUnavailableError(`Could not store the proposal (${res.status})`);
    },

    async transitionProposal(id: string, from: ProposalStatus, next: Proposal) {
      const r = await rows<{ id: string }>(
        await call(
          "PATCH",
          `agent_console_proposals?id=eq.${enc(id)}&status=eq.${enc(from)}&select=id`,
          { status: next.status, data: next },
          { prefer: "return=representation" },
        ),
      );
      return r.length === 1;
    },

    async claimIdempotency(key, rec) {
      const res = await call(
        "POST",
        "agent_console_idempotency",
        { key, user_id: rec.userId, proposal_id: rec.proposalId, state: rec.state },
        { prefer: "return=minimal" },
      );
      if (res.ok) return null; // claimed now
      if (res.status !== 409) throw new StateUnavailableError(`Could not claim the idempotency key (${res.status})`);
      const r = await rows<IdemRow>(await call("GET", `agent_console_idempotency?key=eq.${enc(key)}&select=*`));
      // A 409 we cannot read back (another user's key, hidden by RLS) is still "already used".
      return r[0] ? toIdem(r[0]) : { state: "in_progress", userId: "", proposalId: "" };
    },

    async setIdempotency(key, rec) {
      const body =
        rec.state === "done"
          ? { state: "done", response_status: rec.status, response_body: rec.body }
          : { state: "in_progress" };
      const res = await call("PATCH", `agent_console_idempotency?key=eq.${enc(key)}`, body, { prefer: "return=minimal" });
      if (!res.ok) throw new StateUnavailableError(`Could not finish the idempotency record (${res.status})`);
    },

    async releaseIdempotency(key) {
      // RLS only lets the owner delete their own in-progress claim.
      await call("DELETE", `agent_console_idempotency?key=eq.${enc(key)}&state=eq.in_progress`, undefined, { prefer: "return=minimal" });
    },

    async recordEvent(kind, userId, atMs) {
      const res = await call("POST", "agent_console_events", { kind, user_id: userId, at: new Date(atMs).toISOString() }, { prefer: "return=minimal" });
      if (!res.ok) throw new StateUnavailableError(`Could not record the rate-limit event (${res.status})`);
    },

    async countEvents(kind, userId, sinceMs) {
      const r = await rows<{ id: number }>(
        await call("GET", `agent_console_events?kind=eq.${enc(kind)}&user_id=eq.${enc(userId)}&at=gte.${enc(new Date(sinceMs).toISOString())}&select=id&limit=1000`),
      );
      return r.length;
    },

    async addSpend(day, usd) {
      const res = await call("POST", "agent_console_spend", { day, usd }, { prefer: "return=minimal" });
      if (!res.ok) throw new StateUnavailableError(`Could not record spend (${res.status})`);
    },

    async getSpend(day) {
      const r = await rows<{ usd: number | string }>(await call("GET", `agent_console_spend?day=eq.${enc(day)}&select=usd&limit=10000`));
      return r.reduce((sum, x) => sum + Number(x.usd), 0);
    },

    async claimDraftSlot(day, userId, max) {
      // Each slot is a primary-key row in the idempotency table ("draftslot-<day>-<n>"), so two
      // concurrent drafts can never take the same slot. Stored as "done", so the existing RLS
      // delete policy (in-progress claims only) cannot free it again. No schema change needed.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new StateUnavailableError("bad day");
      for (let n = 1; n <= max; n++) {
        const res = await call(
          "POST",
          "agent_console_idempotency",
          { key: `draftslot-${day}-${n}`, user_id: userId, proposal_id: crypto.randomUUID(), state: "done", response_status: 0, response_body: { kind: "draft_slot" } },
          { prefer: "return=minimal" },
        );
        if (res.ok) return true;
        if (res.status !== 409) throw new StateUnavailableError(`Could not reserve a draft slot (${res.status})`);
      }
      return false;
    },

    async appendAudit(e: AuditEntry) {
      await call(
        "POST",
        "agent_console_audit",
        {
          at: e.at,
          user_id: e.userId,
          action: e.action,
          outcome: e.outcome,
          proposal_id: e.proposalId ?? null,
          diff_hash: e.diffHash ?? null,
          base_sha: e.baseSha ?? null,
          commit_sha: e.commitSha ?? null,
        },
        { prefer: "return=minimal" },
      );
    },
  };
}
