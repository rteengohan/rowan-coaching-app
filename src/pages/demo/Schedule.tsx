/*
 * Schedule, calendar, call preview and reminder settings (Step 12, Wave 2, owner: Tess).
 * Status: Sandbox/Test. Video calls: Needs account (no real video service is used).
 * The coach zone below is a FICTIONAL assumption for the demo.
 */
import { useState } from "react";
import { Button, Card, Field, Sheet, StatusBadge } from "../../ui/index.ts";
import { seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { Reminder } from "../../domain/types.ts";
import { applyQuietHours, buildIcs, formatInZone, nextOccurrences } from "../../reminders/dispatcher.ts";

const COACH_TZ = "America/Chicago"; // fictional coach zone for the demo
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ZONES = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Europe/London", "Asia/Tokyo"];
const KIND_NAMES: Record<string, string> = { workout: "Workout reminder", checkin: "Weekly check-in reminder", weigh_in: "Weigh-in reminder" };

function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

function zoneOptions(...extra: string[]): string[] {
  return [...new Set([...extra, ...ZONES])];
}

function ReminderEditor(p: { reminder: Reminder; zones: string[]; onSave(r: Reminder): Promise<void> }) {
  const [draft, setDraft] = useState(p.reminder);
  const [msg, setMsg] = useState<string | null>(null);
  const name = KIND_NAMES[draft.kind] ?? "Reminder";
  const toggleDay = (d: number) =>
    setDraft({ ...draft, days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() });
  return (
    <fieldset className="stack" data-testid="reminder-editor">
      <legend>{name}</legend>
      <label>
        <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} /> On
      </label>
      <Field label="Time">
        <input type="time" value={draft.localTime} onChange={(e) => setDraft({ ...draft, localTime: e.target.value })} />
      </Field>
      <div className="cluster" role="group" aria-label={`${name} days`}>
        {DAYS.map((label, d) => (
          <label key={label}>
            <input type="checkbox" checked={draft.days.includes(d)} onChange={() => toggleDay(d)} /> {label}
          </label>
        ))}
      </div>
      <Field label="Time zone">
        <select value={draft.tz} onChange={(e) => setDraft({ ...draft, tz: e.target.value })}>
          {zoneOptions(draft.tz, ...p.zones).map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </Field>
      <Button
        type="button"
        variant="secondary"
        onClick={() =>
          void p.onSave(draft).then(
            () => setMsg("Saved."),
            () => setMsg("That did not save. Please try again."),
          )
        }
      >
        Save {name.toLowerCase()}
      </Button>
      {msg !== null ? <p role="status">{msg}</p> : null}
    </fieldset>
  );
}

export function Schedule() {
  const { state, store } = useDemo();
  const [callOpen, setCallOpen] = useState(false);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  if (state === null) return <p>Loading schedule…</p>;

  const call = seedWeek.nextCall;
  const clientTz = state.prefs.tz;
  const device = deviceZone();
  const now = new Date().toISOString();
  const attendance = state.attendance.find((a) => a.meetingId === call.id);

  function downloadIcs() {
    const blob = new Blob([buildIcs(call, new Date().toISOString())], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "weekly-call.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function record(status: "attended" | "missed" | "excused") {
    try {
      await store.upsert("attendance", {
        id: `attendance-${call.id}`,
        meetingId: call.id,
        clientId: call.clientId ?? seedWeek.client.id,
        status,
        recordedAt: new Date().toISOString(),
      });
      if (note.trim() !== "") {
        await store.addFollowUp({ clientId: call.clientId ?? seedWeek.client.id, meetingId: call.id, text: note.trim(), owner: "coach" });
        setNote("");
      }
      setMsg("Saved.");
    } catch {
      setMsg("That did not save. Please try again.");
    }
  }

  const upcoming = state.reminders
    .filter((r) => r.enabled)
    .flatMap((r) =>
      nextOccurrences(r, now, 3).map((utc) => {
        const eff = applyQuietHours(utc, r.tz, state.prefs.quietHours);
        return { key: `${r.id}-${utc}`, name: KIND_NAMES[r.kind] ?? "Reminder", eff, tz: r.tz, moved: eff !== utc };
      }),
    )
    .sort((a, b) => a.eff.localeCompare(b.eff))
    .slice(0, 6);

  return (
    <div className="stack">
      <h1>Schedule</h1>

      <Card title={call.title} eyebrow="Next call" className="stack">
        <ul>
          <li>
            Your time ({clientTz}): <strong>{formatInZone(call.startUtc, clientTz)}</strong>
          </li>
          {device !== clientTz ? (
            <li>
              This device ({device}): {formatInZone(call.startUtc, device)}
            </li>
          ) : null}
          <li>
            Coach ({COACH_TZ}, a fictional demo zone): {formatInZone(call.startUtc, COACH_TZ)}
          </li>
          <li>{call.durationMinutes} minutes</li>
        </ul>
        <div className="cluster">
          <Button type="button" variant="secondary" onClick={downloadIcs}>
            Add to calendar
          </Button>
          <Button type="button" variant="primary" onClick={() => setCallOpen(true)}>
            Join call (preview)
          </Button>
        </div>
      </Card>

      <Card title="Video call" className="stack">
        <p>
          <StatusBadge label="Needs account" /> Video calls: Needs account. In the meantime Rowan may share a Zoom link.
        </p>
      </Card>
      <Sheet open={callOpen} onClose={() => setCallOpen(false)} title="Call preview (simulated)">
        <div className="stack">
          <p>
            <StatusBadge label="Needs account" /> Video calls: Needs account. In the meantime Rowan may share a Zoom link.
          </p>
          <p>This is a simulated call screen. No camera, microphone or video service is used.</p>
          <Button type="button" variant="secondary" onClick={() => setCallOpen(false)}>
            Leave preview
          </Button>
        </div>
      </Sheet>

      <Card title="Reminder settings" className="stack">
        <Field label="Your time zone">
          <select value={clientTz} onChange={(e) => void store.setPrefs({ tz: e.target.value })}>
            {zoneOptions(clientTz, device).map((z) => (
              <option key={z} value={z}>
                {z}
                {z === device ? " (this device)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="cluster">
          <Field label="Quiet hours start">
            <input type="time" value={state.prefs.quietHours.start} onChange={(e) => void store.setPrefs({ quietHours: { start: e.target.value } })} />
          </Field>
          <Field label="Quiet hours end" hint="Reminders wait until this time.">
            <input type="time" value={state.prefs.quietHours.end} onChange={(e) => void store.setPrefs({ quietHours: { end: e.target.value } })} />
          </Field>
        </div>
        {state.reminders.map((r) => (
          <ReminderEditor
            key={`${r.id}-${r.localTime}-${r.tz}-${r.enabled}-${r.days.join("")}`}
            reminder={r}
            zones={[clientTz, device]}
            onSave={async (next) => {
              await store.upsert("reminders", next);
            }}
          />
        ))}
      </Card>

      <Card title="Upcoming reminders" className="stack">
        {upcoming.length === 0 ? (
          <p>No reminders are on. Turn one on above whenever it would help.</p>
        ) : (
          <ul>
            {upcoming.map((u) => (
              <li key={u.key}>
                {u.name}: {formatInZone(u.eff, u.tz)}
                {u.moved ? " (moved to after quiet hours)" : ""}
              </li>
            ))}
          </ul>
        )}
        <p className="muted">Preview only. Nothing is sent from this demo.</p>
      </Card>

      {state.role === "coach" ? (
        <Card title="Attendance for this call" className="stack">
          <p>{attendance !== undefined ? `Recorded: ${attendance.status === "excused" ? "rescheduled" : attendance.status}.` : "Not recorded yet."}</p>
          <Field label="Follow-up (optional)">
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="cluster">
            <Button type="button" variant="secondary" onClick={() => void record("attended")}>
              Attended
            </Button>
            <Button type="button" variant="secondary" onClick={() => void record("missed")}>
              Missed
            </Button>
            <Button type="button" variant="secondary" onClick={() => void record("excused")}>
              Rescheduled
            </Button>
          </div>
          {msg !== null ? <p role="status">{msg}</p> : null}
        </Card>
      ) : null}
    </div>
  );
}
