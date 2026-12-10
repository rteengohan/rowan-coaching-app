/*
 * Demo call agenda. Wave 1, owner: Wren.
 * Shared items roll in through `agendaItems` (drafts never do, D25). Open follow-ups can be
 * marked done. Call time is shown in the client's zone and names the zone (D20).
 */
import { Link, useNavigate } from "react-router-dom";
import { Button, Card } from "../../ui/index.ts";
import { seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import { agendaItems } from "../../domain/handoff.ts";
import type { FollowUp } from "../../domain/types.ts";
import { copy, describeItem, formatInstant, zoneName } from "../../copy/strings.ts";
import { ActionError, useAsyncAction } from "../../app/demo-helpers.tsx";

function FollowUpRow(p: { followUp: FollowUp; store: DemoStore }) {
  const { followUp, store } = p;
  const action = useAsyncAction();
  return (
    <li className="stack" data-testid="followup-item">
      <div>
        <p>{followUp.text}</p>
        <p className="muted">{followUp.owner === "client" ? copy.agenda.ownerClient : copy.agenda.ownerCoach}</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        data-testid="followup-done"
        aria-label={copy.agenda.markDoneLabel(followUp.text)}
        disabled={action.busy}
        onClick={() =>
          void action.run(async () => {
            await store.completeFollowUp(followUp.id);
          }, copy.agenda.markDoneFailed)
        }
      >
        {action.busy ? copy.agenda.markingDone : copy.agenda.markDone}
      </Button>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </li>
  );
}

export function Agenda() {
  const { state, store } = useDemo();
  const navigate = useNavigate();
  const goToday = useAsyncAction();

  const { client, nextCall } = seedWeek;

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.agenda.title}</h1>
        <p role="status">{copy.errors.loading}</p>
      </div>
    );
  }

  const items = agendaItems(state);
  const openFollowUps = state.followUps.filter((f) => f.status === "open");

  return (
    <div className="page stack">
      <header className="stack">
        <h1>{copy.agenda.title}</h1>
        <p className="muted">{copy.agenda.lede}</p>
      </header>

      <Card title={copy.agenda.nextCallTitle} className="stack">
        <p data-testid="next-call-time">
          <strong>{formatInstant(nextCall.startUtc, client.tz)}</strong>
        </p>
        <p className="muted">{nextCall.title}</p>
        <p className="muted">{copy.agenda.nextCallZone(zoneName(client.tz))}</p>
      </Card>

      <Card title={copy.agenda.itemsTitle} className="stack">
        {items.length === 0 ? (
          <div className="stack" data-testid="agenda-empty">
            <strong>{copy.agenda.itemsEmptyTitle}</strong>
            <p>{copy.agenda.itemsEmptyBody}</p>
            <Button
              type="button"
              variant="secondary"
              disabled={goToday.busy}
              onClick={() =>
                void goToday.run(async () => {
                  await store.setRole("client");
                  navigate("/demo/today");
                }, copy.demoBar.switchFailed)
              }
            >
              {copy.agenda.itemsEmptyButton}
            </Button>
            <ActionError message={goToday.error} onRetry={() => void goToday.retry()} busy={goToday.busy} />
          </div>
        ) : (
          <ul className="stack">
            {items.map(({ item, action }) => (
              <li key={`${item.id}-${action.id}`} data-testid="agenda-item" className="stack">
                <strong>{describeItem(item.kind, item.note)}</strong>
                <p className="muted">
                  {action.kind === "flag_for_call"
                    ? copy.agenda.flaggedTag
                    : action.kind === "reply"
                      ? copy.agenda.replyTag
                      : copy.agenda.followUpTag}
                  {action.text ? `: ${action.text}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={copy.agenda.followUpsTitle} className="stack">
        {openFollowUps.length === 0 ? (
          <p data-testid="followups-empty">{copy.agenda.followUpsEmpty}</p>
        ) : (
          <ul className="stack">
            {openFollowUps.map((f) => (
              <FollowUpRow key={f.id} followUp={f} store={store} />
            ))}
          </ul>
        )}
      </Card>

      <p>
        <Link to="/demo/inbox">{copy.nav.inbox}</Link>
      </p>
    </div>
  );
}
