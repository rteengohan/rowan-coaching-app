import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, StatusBadge } from "../../ui/index.ts";
import { ActionError, useAsyncAction } from "../../app/demo-helpers.tsx";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import { DEMO_CLIENT_ID, PILOT_CLIENTS, seedWeek } from "../../demo/seed.ts";
import { dateIn } from "../../copy/strings.ts";
import { packageFor, packageRemaining } from "../../domain/coaching.ts";
import { requestCall, unconfiguredProvider, type CallKind, type CallResult } from "../../video/calls.ts";

/** Video calls (safe boundary, no provider connected) and session packages (tracked, never charged). */

const COACH_ID = "coach-rowan";

export function Sessions(p: { store?: DemoStore } = {}) {
  const { state, store } = useDemo(p.store);
  const [kind, setKind] = useState<CallKind>("one_to_one");
  const [invited, setInvited] = useState<string[]>([DEMO_CLIENT_ID]);
  const [result, setResult] = useState<CallResult | null>(null);
  const action = useAsyncAction();
  if (!state) return <div className="page stack"><h1>Sessions</h1></div>;

  const coach = state.role === "coach";
  const pkg = packageFor(state, DEMO_CLIENT_ID);
  const today = dateIn(new Date(), seedWeek.client.tz);

  async function startCall() {
    setResult(await requestCall(unconfiguredProvider, { kind, hostId: COACH_ID, invitees: coach ? invited : [] }, PILOT_CLIENTS.map((c) => c.id)));
  }

  return (
    <div className="page stack">
      <header className="page-head">
        <h1>Sessions</h1>
        <p className="lede">Your calls with Coach Rowan and the sessions left in your package.</p>
      </header>

      <Card title="Video calls">
        <p>
          Private 1:1 calls and invitation-only group calls are planned to open inside the app, with no Zoom needed. In this sample week no
          video provider is connected, so no call can start. <StatusBadge label="Needs account" />
        </p>
        {coach ? (
          <fieldset className="stack">
            <legend>Who's invited</legend>
            <label className="cluster check">
              <input type="radio" name="call-kind" checked={kind === "one_to_one"} onChange={() => { setKind("one_to_one"); setInvited([DEMO_CLIENT_ID]); }} />
              <span>Private 1:1</span>
            </label>
            <label className="cluster check">
              <input type="radio" name="call-kind" checked={kind === "group"} onChange={() => setKind("group")} />
              <span>Invitation-only group</span>
            </label>
            {PILOT_CLIENTS.map((c) => (
              <label key={c.id} className="cluster check">
                <input
                  type="checkbox"
                  data-testid={`call-invite-${c.name.split(" ")[0]?.toLowerCase()}`}
                  checked={invited.includes(c.id)}
                  onChange={(e) => setInvited(e.target.checked ? [...invited, c.id] : invited.filter((x) => x !== c.id))}
                />
                <span>{c.name}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <p className="muted">Coach Rowan invites you to each call. You'll join from here once calls are set up.</p>
        )}
        {coach ? (
          <Button type="button" variant="secondary" data-testid="call-start" onClick={() => void startCall()}>
            Request a call
          </Button>
        ) : null}
        {result ? (
          <p role="status" className={result.status === "refused" ? "inline-error" : "notice"} data-testid="call-result">
            {result.status === "created" ? "Call room created." : result.message}
          </p>
        ) : null}
        <p className="muted">
          What it would take: a video provider account and Rowan's approval. Ellis's estimate for the fictional three-person pilot is about 1,200
          participant-minutes a month, inside the supplied included amount, with no automatic spending cap.
        </p>
      </Card>

      <Card title="Your sessions package">
        {pkg ? (
          <div className="stack" data-testid="package">
            <p>
              <strong>{pkg.name}</strong>: {pkg.used.length} used, <span data-testid="package-remaining">{packageRemaining(pkg)}</span> left of{" "}
              {pkg.sessionsTotal}.
            </p>
            <ul className="muted">
              {pkg.used.map((u) => (
                <li key={u.id}>Used on {u.day}</li>
              ))}
            </ul>
            {coach ? (
              <Button
                type="button"
                variant="secondary"
                data-testid="package-use"
                disabled={action.busy || packageRemaining(pkg) === 0}
                onClick={() =>
                  void action.run(async () => {
                    await store.upsert("packages", { ...pkg, used: [...pkg.used, { id: `u-${Date.now()}`, day: today }] });
                  }, "That didn't save. Try again.")
                }
              >
                Record a session used today
              </Button>
            ) : null}
            <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
            <p className="muted">
              Tracking only: nothing is charged here. Payments stay on the <Link to="/demo/payments">Payments</Link> page (test mode, off).{" "}
              <StatusBadge label="Sandbox/Test" />
            </p>
          </div>
        ) : (
          <p className="state-empty">No package yet.</p>
        )}
      </Card>
    </div>
  );
}
