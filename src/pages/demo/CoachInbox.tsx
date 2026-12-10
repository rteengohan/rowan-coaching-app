/*
 * Demo coach inbox (coach view). Wave 1, owner: Wren.
 * Shows shared items only, through `coachVisibleItems` (D25: drafts never appear).
 * The Client/Coach switch is a demo view, not security.
 */
import { ItemContext } from "./ItemContext.tsx";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Field } from "../../ui/index.ts";
import { MediaPreview } from "../../capture/MediaPreview.tsx";
import { seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import { coachVisibleItems } from "../../domain/handoff.ts";
import type { CaptureItem } from "../../domain/types.ts";
import { copy, formatInstant, kindWord } from "../../copy/strings.ts";
import { ActionError, ViewSwitchNote, newId, useAsyncAction } from "../../app/demo-helpers.tsx";

function InboxItem(p: { item: CaptureItem; state: DemoState; store: DemoStore }) {
  const { item, state, store } = p;
  const clientName = item.clientId === seedWeek.client.id ? seedWeek.client.name : copy.inbox.clientFallback;
  const firstName = clientName.split(" ")[0] ?? clientName;

  const replies = state.coachActions.filter((a) => a.itemId === item.id && a.kind === "reply");
  const isFlagged = state.coachActions.some((a) => a.itemId === item.id && a.kind === "flag_for_call");
  const followUps = state.followUps.filter((f) => f.itemId === item.id);

  const [replyText, setReplyText] = useState("");
  const replyId = useRef(newId());
  const reply = useAsyncAction();

  const [followUpText, setFollowUpText] = useState("");
  const followUpId = useRef(newId());
  const followUp = useAsyncAction();

  const flag = useAsyncAction();

  function sendReply(): Promise<boolean> {
    const text = replyText.trim();
    if (!text) return Promise.resolve(false);
    return reply.run(async () => {
      await store.coachReply(item.id, text, replyId.current);
      replyId.current = newId();
      setReplyText("");
    }, copy.inbox.replyFailed);
  }

  function addFollowUp(): Promise<boolean> {
    const text = followUpText.trim();
    if (!text) return Promise.resolve(false);
    return followUp.run(async () => {
      await store.addFollowUp({
        id: followUpId.current,
        clientId: item.clientId,
        itemId: item.id,
        text,
        owner: "client",
      });
      followUpId.current = newId();
      setFollowUpText("");
    }, copy.inbox.followUpFailed);
  }

  function onReplySubmit(event: FormEvent) {
    event.preventDefault();
    void sendReply();
  }

  function onFollowUpSubmit(event: FormEvent) {
    event.preventDefault();
    void addFollowUp();
  }

  return (
    <li>
      <Card as="article" className="stack" title={clientName} eyebrow={item.shareMode === "save_for_call" ? copy.inbox.savedForCall : copy.inbox.sentNow}>
        <div data-testid="inbox-item" className="stack">
          <ItemContext context={item.context} />
          <p className="muted">{copy.inbox.sharedAt(formatInstant(item.sharedAt ?? item.createdAt))}</p>

          <div className="question">
            <strong>{copy.inbox.questionLabel}</strong>
            <p>{item.note?.trim() ? item.note : copy.inbox.noQuestion}</p>
          </div>

          {item.mediaRef && item.kind !== "text" ? (
            <div className="clip">
              <MediaPreview mediaRef={item.mediaRef} kind={item.kind} label={`${firstName}'s ${kindWord(item.kind)}`} />
            </div>
          ) : null}

          {replies.length > 0 ? (
            <div className="stack">
              <strong>{copy.inbox.replySent}</strong>
              <ul className="stack">
                {replies.map((r) => (
                  <li key={r.id}>{r.text}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <form className="stack" onSubmit={onReplySubmit}>
            <Field label={copy.inbox.replyLabel(firstName)} hint={copy.inbox.replyHint}>
              <input
                type="text"
                data-testid="coach-reply-input"
                value={replyText}
                maxLength={500}
                onChange={(e) => setReplyText(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              data-testid="coach-reply-send"
              disabled={reply.busy || replyText.trim() === ""}
            >
              {reply.busy ? copy.inbox.replySending : copy.inbox.replySend}
            </Button>
            <ActionError message={reply.error} onRetry={() => void reply.retry()} busy={reply.busy} />
          </form>

          <div className="stack">
            <Button
              type="button"
              variant="secondary"
              data-testid="flag-for-call"
              aria-pressed={isFlagged}
              disabled={flag.busy || isFlagged}
              onClick={() =>
                void flag.run(async () => {
                  await store.flagForCall(item.id);
                }, copy.inbox.flagFailed)
              }
            >
              {isFlagged ? copy.inbox.flagged : copy.inbox.flag}
            </Button>
            <ActionError message={flag.error} onRetry={() => void flag.retry()} busy={flag.busy} />
          </div>

          <form className="stack" onSubmit={onFollowUpSubmit}>
            <Field label={copy.inbox.followUpLabel} hint={copy.inbox.followUpHint}>
              <input
                type="text"
                data-testid="followup-input"
                value={followUpText}
                maxLength={300}
                onChange={(e) => setFollowUpText(e.target.value)}
              />
            </Field>
            <Button
              type="submit"
              variant="secondary"
              data-testid="followup-add"
              disabled={followUp.busy || followUpText.trim() === ""}
            >
              {followUp.busy ? copy.inbox.followUpAdding : copy.inbox.followUpAdd}
            </Button>
            <ActionError message={followUp.error} onRetry={() => void followUp.retry()} busy={followUp.busy} />
          </form>

          {followUps.length > 0 ? (
            <div className="stack">
              <strong>{copy.inbox.followUpsTitle}</strong>
              <ul className="stack">
                {followUps.map((f) => (
                  <li key={f.id}>
                    {f.text} <span className="muted">({f.status === "done" ? copy.inbox.followUpDone : copy.inbox.followUpOpen})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Card>
    </li>
  );
}

export function CoachInbox() {
  const { state, store } = useDemo();
  const navigate = useNavigate();
  const goToClient = useAsyncAction();

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.inbox.title}</h1>
        <p role="status">{copy.errors.loading}</p>
      </div>
    );
  }

  if (state.role === "client") {
    return (
      <div className="page stack">
        <h1>{copy.inbox.title}</h1>
        <ViewSwitchNote
          title={copy.inbox.roleNoteTitle}
          body={copy.inbox.roleNoteBody}
          buttonLabel={copy.inbox.roleNoteButton}
          onSwitch={() => store.setRole("coach")}
        />
      </div>
    );
  }

  const items = [...coachVisibleItems(state)].sort((a, b) =>
    (b.sharedAt ?? b.createdAt).localeCompare(a.sharedAt ?? a.createdAt),
  );

  return (
    <div className="page stack">
      <header className="page-head">
        <h1>{copy.inbox.title}</h1>
        <p className="muted">{copy.inbox.lede}</p>
        <p data-testid="inbox-count">{copy.inbox.count(items.length)}</p>
      </header>

      {items.length === 0 ? (
        <Card title={copy.inbox.emptyTitle} className="stack">
          <div data-testid="inbox-empty" className="stack state-empty">
            <p>{copy.inbox.emptyBody}</p>
            <Button
              type="button"
              variant="primary"
              disabled={goToClient.busy}
              onClick={() =>
                void goToClient.run(async () => {
                  await store.setRole("client");
                  navigate("/demo/today");
                }, copy.demoBar.switchFailed)
              }
            >
              {copy.inbox.emptyButton}
            </Button>
            <ActionError message={goToClient.error} onRetry={() => void goToClient.retry()} busy={goToClient.busy} />
          </div>
        </Card>
      ) : (
        <ul className="stack inbox-list">
          {items.map((item) => (
            <InboxItem key={item.id} item={item} state={state} store={store} />
          ))}
        </ul>
      )}
    </div>
  );
}
