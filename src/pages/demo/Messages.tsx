/*
 * Demo "Messages". Step 12 Wave 2, owner: Wren.
 * A simple thread between the demo client and Coach Rowan. The Client/Coach switch is a demo
 * VIEW, never authorization. A message id is created once per draft and kept until the send
 * succeeds, so a retry upserts the same record and never duplicates. Fictional data only.
 * `store` is an optional prop so tests can inject their own store; routes render <Messages />.
 */
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { ActionError, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import { DEMO_CLIENT_ID, seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import type { Message } from "../../domain/types.ts";
import { formatInstant } from "../../copy/strings.ts";

const copy = {
  title: "Messages",
  loading: "Getting your messages ready…",
  lede: (coach: string) => `A simple thread with ${coach}. Short and kind is perfect.`,
  todayNote: "Shared items and replies also appear on Today.",
  todayLink: "Go to Today",
  threadLabel: (coach: string) => `Conversation with ${coach}`,
  emptyTitle: "No messages yet",
  emptyBody: "Say hello below. Coach Rowan will answer when they can.",
  fromClient: "You",
  fromCoach: (coach: string) => coach,
  composeClient: (coach: string) => `Message to ${coach}`,
  composeCoach: "Reply to the client",
  composeHint: "Up to 500 characters.",
  send: "Send message",
  sendReply: "Send reply",
  sending: "Sending…",
  sentNotice: "Message sent.",
  empty: "Please write a message first.",
  failed: "That didn't send. Your message is still here, so you can try again.",
  statusNote: "Sample data on this device only.",
  coachViewNote: "You're replying as Coach Rowan in the demo view.",
} as const;

export function Messages(p: { store?: DemoStore } = {}) {
  const { state, store } = useDemo(p.store);
  const [text, setText] = useState("");
  const [empty, setEmpty] = useState(false);
  const [notice, setNotice] = useState("");
  // One id per message being written. It changes only after a successful send.
  const messageId = useRef<string>(newId());
  const send = useAsyncAction();

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.title}</h1>
        <p role="status">{copy.loading}</p>
      </div>
    );
  }

  const coachName = seedWeek.coach.name;
  const tz = seedWeek.client.tz;
  const asCoach = state.role === "coach";
  const thread = state.messages
    .filter((m) => m.clientId === DEMO_CLIENT_ID)
    .slice()
    .sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : 0));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (send.busy) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setEmpty(true);
      return;
    }
    setEmpty(false);
    const record: Message = {
      id: messageId.current,
      clientId: DEMO_CLIENT_ID,
      from: asCoach ? "coach" : "client",
      text: trimmed,
      sentAt: new Date().toISOString(),
    };
    void send
      .run(async () => {
        await store.upsert("messages", record);
      }, copy.failed)
      .then((ok) => {
        if (ok) {
          messageId.current = newId();
          setText("");
          setNotice(copy.sentNotice);
        }
      });
  }

  return (
    <div className="page stack">
      <header className="stack">
        <h1>{copy.title}</h1>
        <p className="muted">{copy.lede(coachName)}</p>
        <p className="cluster">
          <StatusBadge label="Sandbox/Test" />
          <span className="muted">{copy.statusNote}</span>
        </p>
        <p data-testid="messages-today-note">
          {copy.todayNote} <Link to="/demo/today">{copy.todayLink}</Link>
        </p>
      </header>

      <Card title={copy.threadLabel(coachName)} className="stack">
        {/* role="log" is a polite live region: new messages are announced without moving focus. */}
        <ol className="stack" role="log" aria-label={copy.threadLabel(coachName)} data-testid="message-thread">
          {thread.map((m) => (
            <li key={m.id} className="stack" data-testid="message-row" data-from={m.from}>
              <strong>{m.from === "coach" ? copy.fromCoach(coachName) : copy.fromClient}</strong>
              <p>{m.text}</p>
              <span className="muted">{formatInstant(m.sentAt, tz)}</span>
            </li>
          ))}
        </ol>
        {thread.length === 0 ? (
          <div className="stack" data-testid="messages-empty">
            <strong>{copy.emptyTitle}</strong>
            <p>{copy.emptyBody}</p>
          </div>
        ) : null}
        <p role="status" className={notice ? "notice" : "visually-hidden"} data-testid="message-notice">
          {notice}
        </p>
      </Card>

      <Card className="stack">
        <form className="stack" onSubmit={submit} noValidate data-testid="message-form">
          {asCoach ? <p className="muted">{copy.coachViewNote}</p> : null}
          <Field label={asCoach ? copy.composeCoach : copy.composeClient(coachName)} hint={empty ? copy.empty : copy.composeHint}>
            <textarea
              data-testid="message-text"
              rows={3}
              maxLength={500}
              aria-invalid={empty}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setNotice("");
              }}
            />
          </Field>
          <Button type="submit" variant="primary" data-testid="message-send" disabled={send.busy}>
            {send.busy ? copy.sending : asCoach ? copy.sendReply : copy.send}
          </Button>
          <ActionError message={send.error} onRetry={() => void send.retry()} busy={send.busy} />
        </form>
      </Card>
    </div>
  );
}
