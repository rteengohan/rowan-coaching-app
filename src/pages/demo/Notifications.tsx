/*
 * In-app notification center (Step 12, Wave 2, owner: Tess). Status: Sandbox/Test.
 * "Generate due reminders now" previews the dispatcher against the demo data. Nothing is sent
 * anywhere: push and email need an account and an opt-in, and neither exists yet.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, StatusBadge } from "../../ui/index.ts";
import { DEMO_CLIENT_ID } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { AppNotification } from "../../domain/types.ts";
import {
  deliveriesFromNotifications,
  dueDeliveries,
  formatInZone,
  notificationIdFor,
  type SkippedReminder,
} from "../../reminders/dispatcher.ts";

const TITLES: Record<string, string> = {
  checkin: "Your weekly check-in is ready",
  workout: "Time for today's workout",
  weigh_in: "Weigh-in (optional)",
  meeting: "Your call is coming up",
  next_action: "One next action is waiting",
  payment_due: "A payment is coming up",
  payment_late: "A payment reminder",
};
const ROUTES: Record<string, string> = { checkin: "/demo/today", workout: "/demo/today", meeting: "/demo/schedule" };

export function Notifications() {
  const { state, store } = useDemo();
  const [skipped, setSkipped] = useState<SkippedReminder[] | null>(null);
  const [made, setMade] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state === null) return <p>Loading notifications…</p>;
  const tz = state.prefs.tz;
  const list = [...state.notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = list.filter((n) => !n.read).length;

  async function guard(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch {
      setError("That did not save. Please try again.");
    }
  }

  const markRead = (n: AppNotification) =>
    guard(async () => {
      await store.upsert("notifications", { ...n, read: true, readAt: new Date().toISOString() });
    });
  const markAll = () =>
    guard(async () => {
      const now = new Date().toISOString();
      for (const n of list) if (!n.read) await store.upsert("notifications", { ...n, read: true, readAt: now });
    });

  const generate = () =>
    guard(async () => {
      if (state === null) return;
      const now = new Date().toISOString();
      const result = dueDeliveries(state.reminders, deliveriesFromNotifications(state.notifications), now, {
        recipientId: DEMO_CLIENT_ID,
        quietHours: state.prefs.quietHours,
        checkinSubmissions: state.checkinSubmissions,
        workoutLogs: state.workoutLogs,
      });
      for (const d of result.due) {
        await store.upsert("notifications", {
          id: notificationIdFor(d),
          kind: "reminder",
          recipientId: DEMO_CLIENT_ID,
          title: TITLES[d.kind] ?? "A gentle reminder",
          body: `Scheduled for ${formatInZone(d.dueUtc, tz)}. One small step is enough.`,
          read: false,
          href: ROUTES[d.kind] ?? "/demo/today",
          createdAt: now,
        });
      }
      setMade(result.due.length);
      setSkipped(result.skipped);
    });

  return (
    <div className="stack">
      <h1>Notifications</h1>
      <Card title="In-app notifications" eyebrow={`${unread} unread`} className="stack">
        <p>
          <StatusBadge label="Sandbox/Test" /> Stored on this device only.
        </p>
        {list.length === 0 ? (
          <p>Nothing here yet. We will keep it that way unless there is something worth your time.</p>
        ) : (
          <ul className="stack" aria-label="Notifications">
            {list.map((n) => (
              <li key={n.id} className="stack" data-testid="notification-item">
                <p>
                  <strong>{n.read ? "" : "New: "}{n.title}</strong>
                </p>
                <p>{n.body}</p>
                <p className="muted">{formatInZone(n.createdAt, tz)}</p>
                <div className="cluster">
                  {n.href !== undefined && n.href.startsWith("/") ? <Link to={n.href}>Open</Link> : null}
                  {n.read ? null : (
                    <Button type="button" variant="secondary" onClick={() => void markRead(n)} aria-label={`Mark read: ${n.title}`}>
                      Mark read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Button type="button" variant="secondary" disabled={unread === 0} onClick={() => void markAll()}>
          Mark all read
        </Button>
      </Card>

      <Card title="Generate due reminders now (preview)" className="stack">
        <p>
          Runs the same rules the scheduled job will use: your local time, quiet hours, one reminder per day, and silence once the task is done.
        </p>
        <Button type="button" variant="primary" onClick={() => void generate()} data-testid="generate-reminders">
          Generate due reminders now (preview)
        </Button>
        {made !== null ? <p role="status">{made === 0 ? "Nothing is due right now." : `Added ${made} in-app notification${made === 1 ? "" : "s"}.`}</p> : null}
        {skipped !== null && skipped.length > 0 ? (
          <ul aria-label="Skipped reminders">
            {skipped.map((s) => (
              <li key={s.slot}>{s.reason}</li>
            ))}
          </ul>
        ) : null}
        {error !== null ? <p role="alert">{error}</p> : null}
      </Card>

      <Card title="Push and email" className="stack">
        <p>
          <StatusBadge label="Needs account" /> Push and email are opt-in and come later. Nothing is sent from this demo, to anyone. Email will go to a test inbox only until Rowan enables real sending.
        </p>
      </Card>
    </div>
  );
}
