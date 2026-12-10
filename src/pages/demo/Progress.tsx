/*
 * Demo "Progress" (client view). Step 12 Wave 2, owner: Wren.
 * Sections: workout history, goals, challenge check-ins, optional weigh-ins.
 * Everything saves through useDemo()/store only, so one Reset clears it. Fictional data only.
 * Weigh-ins are opt-in, off by default, private, and carry no judgement or medical copy.
 * `store` is an optional prop so tests can inject their own store; routes render <Progress />.
 */
import { Link } from "react-router-dom";
import { challengeDayId } from "../../domain/coaching.ts";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, Card, Field, ProgressRing, StatusBadge } from "../../ui/index.ts";
import { ActionError, ViewSwitchNote, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import { DEMO_CLIENT_ID, seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import type { ChallengeCheckin, IsoDate, WeighIn, WorkoutLog } from "../../domain/types.ts";
import { dateIn, formatInstant, plural } from "../../copy/strings.ts";

const copy = {
  title: "Progress",
  lede: "Your workouts, goals and challenge in one calm place. Any pace counts.",
  loading: "Getting your progress ready…",
  roleNoteTitle: "You're in Coach view",
  roleNoteBody: "Progress is the client's screen. Switch to Client view to see workouts, goals and the challenge.",
  roleNoteButton: "Switch to Client view",

  historyTitle: "Workout history",
  historyEmptyTitle: "No workouts logged yet",
  historyEmptyBody: "Log a set on Today and it shows up here.",
  historyEmptyLink: "Go to Today",
  weeklyTitle: "Sets completed each week",
  weekOf: (day: string) => `Week of ${day}`,
  weekSets: (n: number) => `${n} ${plural(n, "set", "sets")}`,
  weekBarLabel: (day: string, n: number) => `Week of ${day}: ${n} ${plural(n, "set", "sets")} completed`,
  logLine: (n: number) => `${n} ${plural(n, "set", "sets")} done`,
  logUnknown: "Sets not recorded",

  goalsTitle: "Goals",
  goalsEmptyTitle: "No goals yet",
  goalsEmptyBody: "Coach Rowan will set your first goals with you on your weekly call.",
  goalActive: "In progress",
  goalAchieved: "Achieved. Well done.",
  goalPaused: "Paused for now",
  goalTarget: (day: string) => `Aiming for ${day}`,
  goalNoTarget: "No date set. Go at your own pace.",

  challengeTitle: "Challenge",
  challengeCount: (done: number, total: number) => `${done} of ${total} ${plural(total, "day", "days")}`,
  challengeRingLabel: (title: string, done: number, total: number) => `${title}: ${done} of ${total} days checked off`,
  challengeHint: "Tap a day to check it off. Tap again to undo. Any movement you enjoy counts.",
  challengeDayLabel: (day: string, done: boolean) => `${day}, ${done ? "checked off" : "not checked off"}`,
  challengeFailed: "Couldn't save that day. Your other check-offs are safe.",
  challengeEmpty: "This challenge has no days yet.",

  weighTitle: "Weigh-ins (optional)",
  weighOffBody:
    "Weigh-ins are optional and off by default. If you'd like to note your weight, turn them on. Only you can see them, and you can hide them any time.",
  weighOn: "Turn on weigh-ins",
  weighOnFailed: "Couldn't turn weigh-ins on just now. Nothing changed.",
  weighOff: "Hide weigh-ins",
  weighOffNote: "Hiding them keeps your entries on this device. Turn them back on to see them again.",
  weighOffFailed: "Couldn't hide weigh-ins just now. Nothing changed.",
  weighPrivate: "Private to you. Coach Rowan doesn't see these unless you choose to share them.",
  weighValue: "Weight",
  weighValueHint: "A number, like 68.5",
  weighUnit: "Unit",
  weighAdd: "Add weigh-in",
  weighAdding: "Saving…",
  weighInvalid: "Please enter a number above zero.",
  weighFailed: "That weigh-in didn't save. Your number is still here.",
  weighListTitle: "Your weigh-ins",
  weighEmpty: "No weigh-ins yet. Add one whenever you like, or skip them entirely.",
  weighRemove: "Remove",
  weighRemoveLabel: (when: string) => `Remove the weigh-in from ${when}`,
  weighRemoveFailed: "Couldn't remove that one. It is still saved.",
  statusNote: "Sample data on this device only.",
} as const;

/* ---------- small date helpers ---------- */

function dayNumber(iso: IsoDate): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000;
}

function isoFromDayNumber(n: number): IsoDate {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

/** Every calendar day from start to end, inclusive (capped at 31 for safety). */
function daysBetween(start: IsoDate, end: IsoDate): IsoDate[] {
  const first = dayNumber(start);
  const last = dayNumber(end);
  const out: IsoDate[] = [];
  for (let n = first; n <= last && out.length < 31; n += 1) out.push(isoFromDayNumber(n));
  return out;
}

/** Monday (as YYYY-MM-DD) of the week containing the date. 1970-01-01 was a Thursday. */
function mondayOf(day: IsoDate): IsoDate {
  const n = dayNumber(day);
  return isoFromDayNumber(n - ((n + 3) % 7));
}

function shortDay(day: IsoDate): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(dayNumber(day) * 86_400_000),
  );
}

function monthDay(day: IsoDate): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(dayNumber(day) * 86_400_000),
  );
}

/** A stable record id per (challenge, day): the same tap can never create a second record. */
function checkinId(challengeId: string, day: IsoDate): string {
  return `${challengeId.slice(0, 24)}${day.replace(/-/g, "").padStart(12, "0")}`;
}

/* ---------- workout history ---------- */

function WorkoutHistory(p: { state: DemoState; tz: string }) {
  const logs = p.state.workoutLogs
    .filter((l) => l.clientId === DEMO_CLIENT_ID)
    .slice()
    .sort((a, b) => (a.loggedAt < b.loggedAt ? 1 : -1));

  if (logs.length === 0) {
    return (
      <Card title={copy.historyTitle} className="stack">
        <div className="stack state-empty" data-testid="history-empty">
          <strong>{copy.historyEmptyTitle}</strong>
          <p>{copy.historyEmptyBody}</p>
        </div>
      </Card>
    );
  }

  const weeks = new Map<string, number>();
  for (const log of logs) {
    const week = mondayOf(dateIn(new Date(log.loggedAt), p.tz));
    weeks.set(week, (weeks.get(week) ?? 0) + Math.max(0, log.completedSets ?? 0));
  }
  const weekRows = [...weeks.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 6);
  const maxSets = Math.max(1, ...weekRows.map(([, n]) => n));

  return (
    <Card title={copy.historyTitle} className="stack">
      <div className="stack" data-testid="weekly-sets">
        <h3>{copy.weeklyTitle}</h3>
        <ul className="stack">
          {weekRows.map(([week, n]) => (
            <li key={week} className="stack">
              <span>
                {copy.weekOf(monthDay(week))}: <strong>{copy.weekSets(n)}</strong>
              </span>
              <progress value={n} max={maxSets} aria-label={copy.weekBarLabel(monthDay(week), n)} />
            </li>
          ))}
        </ul>
      </div>
      <ul className="stack" data-testid="history-list">
        {logs.map((log: WorkoutLog) => (
          <li key={log.id} className="stack">
            <strong>{formatInstant(log.loggedAt, p.tz)}</strong>
            <span>{log.completedSets === undefined ? copy.logUnknown : copy.logLine(log.completedSets)}</span>
            {log.notes ? <span className="muted">{log.notes}</span> : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- goals ---------- */

function Goals() {
  const { goals } = seedWeek;
  return (
    <Card title={copy.goalsTitle} className="stack">
      {goals.length === 0 ? (
        <div className="stack state-empty" data-testid="goals-empty">
          <strong>{copy.goalsEmptyTitle}</strong>
          <p>{copy.goalsEmptyBody}</p>
        </div>
      ) : (
        <ul className="stack" data-testid="goals-list">
          {goals.map((goal) => (
            <li key={goal.id} className="stack">
              <strong>{goal.title}</strong>
              <span className="muted">
                {goal.status === "achieved" ? copy.goalAchieved : goal.status === "paused" ? copy.goalPaused : copy.goalActive}
                {". "}
                {goal.targetDate ? copy.goalTarget(monthDay(goal.targetDate)) : copy.goalNoTarget}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- challenge ---------- */

function DayButton(p: { day: IsoDate; done: boolean; store: DemoStore }) {
  const action = useAsyncAction();
  const { challenge } = seedWeek;
  // Days can be credited only once they've happened, in the client's own time zone.
  const future = p.day > dateIn(new Date(), seedWeek.client.tz);
  function toggle() {
    if (future) return;
    const next: ChallengeCheckin = {
      id: challengeDayId(DEMO_CLIENT_ID, challenge.id, p.day),
      challengeId: challenge.id,
      day: p.day,
      done: !p.done,
      clientId: DEMO_CLIENT_ID,
    };
    return action.run(async () => {
      await p.store.remove("challengeCheckins", checkinId(challenge.id, p.day)); // older id format, same day
      await p.store.upsert("challengeCheckins", next);
    }, copy.challengeFailed);
  }
  return (
    <li className="stack">
      <Button
        type="button"
        variant={p.done ? "primary" : "secondary"}
        aria-pressed={p.done}
        aria-label={copy.challengeDayLabel(shortDay(p.day), p.done)}
        data-testid={`challenge-day-${p.day}`}
        disabled={action.busy || future}
        onClick={() => void toggle()}
      >
        {shortDay(p.day)}
      </Button>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </li>
  );
}

function Challenge(p: { state: DemoState; store: DemoStore }) {
  const { challenge } = seedWeek;
  const days = daysBetween(challenge.startDate, challenge.endDate);
  const byDay = new Map<string, ChallengeCheckin>();
  for (const c of p.state.challengeCheckins) {
    // Only this client's own days (other pilot clients' check-offs are never counted here).
    if (c.challengeId === challenge.id && c.clientId === DEMO_CLIENT_ID) byDay.set(c.day, c);
  }
  const doneCount = days.filter((d) => byDay.get(d)?.done).length;
  const total = days.length;

  return (
    <Card title={copy.challengeTitle} eyebrow={challenge.title} className="stack">
      {total === 0 ? (
        <p>{copy.challengeEmpty}</p>
      ) : (
        <>
          <div className="cluster progress-item">
            <ProgressRing value={total > 0 ? doneCount / total : 0} label={copy.challengeRingLabel(challenge.title, doneCount, total)} />
            <p data-testid="challenge-count" aria-live="polite">
              <strong>{copy.challengeCount(doneCount, total)}</strong>
            </p>
          </div>
          <p className="muted">{copy.challengeHint}</p>
          <p className="muted">
            Want points, a reward and an optional leaderboard? <Link to="/demo/challenge">Join the consistency challenge</Link>.
          </p>
          <ul className="cluster" data-testid="challenge-days">
            {days.map((day) => (
              <DayButton key={`${p.state.version}-${day}`} day={day} done={byDay.get(day)?.done === true} store={p.store} />
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/* ---------- weigh-ins (optional, off by default) ---------- */

function WeighInsOff(p: { store: DemoStore }) {
  const action = useAsyncAction();
  return (
    <Card title={copy.weighTitle} className="stack">
      <div className="stack" data-testid="weighins-off">
        <p>{copy.weighOffBody}</p>
        <Button
          type="button"
          variant="secondary"
          data-testid="weighins-enable"
          disabled={action.busy}
          onClick={() =>
            void action.run(async () => {
              await p.store.setPrefs({ weighInsEnabled: true });
            }, copy.weighOnFailed)
          }
        >
          {copy.weighOn}
        </Button>
        <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
      </div>
    </Card>
  );
}

function WeighInsOn(p: { state: DemoState; store: DemoStore }) {
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<"kg" | "lb">("kg");
  const [invalid, setInvalid] = useState(false);
  const entryId = useRef<string>(newId());
  const add = useAsyncAction();
  const hide = useAsyncAction();
  const remove = useAsyncAction();
  const tz = p.state.prefs.tz;

  const list = p.state.weighIns
    .filter((w) => w.clientId === DEMO_CLIENT_ID)
    .slice()
    .sort((a, b) => (a.measuredAt < b.measuredAt ? 1 : -1));

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(value.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0 || n >= 1000) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const record: WeighIn = {
      id: entryId.current,
      clientId: DEMO_CLIENT_ID,
      value: Math.round(n * 10) / 10,
      unit,
      measuredAt: new Date().toISOString(),
    };
    void add
      .run(async () => {
        await p.store.upsert("weighIns", record);
      }, copy.weighFailed)
      .then((ok) => {
        if (ok) {
          entryId.current = newId();
          setValue("");
        }
      });
  }

  return (
    <Card title={copy.weighTitle} className="stack">
      <p className="muted" data-testid="weighins-private">
        {copy.weighPrivate}
      </p>
      <form className="stack" onSubmit={submit} noValidate data-testid="weighins-form">
        <Field label={copy.weighValue} hint={invalid ? copy.weighInvalid : copy.weighValueHint}>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            data-testid="weighin-value"
            aria-invalid={invalid}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        <Field label={copy.weighUnit}>
          <select data-testid="weighin-unit" value={unit} onChange={(e) => setUnit(e.target.value === "lb" ? "lb" : "kg")}>
            <option value="kg">kg</option>
            <option value="lb">lb</option>
          </select>
        </Field>
        <Button type="submit" variant="secondary" data-testid="weighin-add" disabled={add.busy}>
          {add.busy ? copy.weighAdding : copy.weighAdd}
        </Button>
        <ActionError message={add.error} onRetry={() => void add.retry()} busy={add.busy} />
      </form>

      <div className="stack">
        <h3>{copy.weighListTitle}</h3>
        {list.length === 0 ? (
          <p data-testid="weighins-empty">{copy.weighEmpty}</p>
        ) : (
          <ul className="stack" data-testid="weighins-list">
            {list.map((w) => {
              const when = formatInstant(w.measuredAt, tz);
              return (
                <li key={w.id} className="cluster" data-testid="weighin-row">
                  <span>
                    <strong>
                      {w.value} {w.unit}
                    </strong>{" "}
                    <span className="muted">{when}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={copy.weighRemoveLabel(when)}
                    disabled={remove.busy}
                    onClick={() =>
                      void remove.run(async () => {
                        await p.store.remove("weighIns", w.id);
                      }, copy.weighRemoveFailed)
                    }
                  >
                    {copy.weighRemove}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <ActionError message={remove.error} onRetry={() => void remove.retry()} busy={remove.busy} />
      </div>

      <div className="stack">
        <Button
          type="button"
          variant="ghost"
          data-testid="weighins-disable"
          disabled={hide.busy}
          onClick={() =>
            void hide.run(async () => {
              await p.store.setPrefs({ weighInsEnabled: false });
            }, copy.weighOffFailed)
          }
        >
          {copy.weighOff}
        </Button>
        <p className="muted">{copy.weighOffNote}</p>
        <ActionError message={hide.error} onRetry={() => void hide.retry()} busy={hide.busy} />
      </div>
    </Card>
  );
}

/* ---------- the page ---------- */

export function Progress(p: { store?: DemoStore } = {}) {
  const { state, store } = useDemo(p.store);

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.title}</h1>
        <p role="status">{copy.loading}</p>
      </div>
    );
  }

  if (state.role === "coach") {
    return (
      <div className="page stack">
        <h1>{copy.title}</h1>
        <ViewSwitchNote
          title={copy.roleNoteTitle}
          body={copy.roleNoteBody}
          buttonLabel={copy.roleNoteButton}
          onSwitch={() => store.setRole("client")}
        />
      </div>
    );
  }

  const tz = seedWeek.client.tz;

  return (
    <div className="page stack">
      <header className="page-head">
        <h1>{copy.title}</h1>
        <p className="muted">{copy.lede}</p>
        <p className="cluster page-head__status">
          <StatusBadge label="Sandbox/Test" />
          <span className="muted">{copy.statusNote}</span>
        </p>
      </header>

      <div className="progress-grid">
        <WorkoutHistory state={state} tz={tz} />
        <Goals />
        <Challenge state={state} store={store} />
        {state.prefs.weighInsEnabled ? <WeighInsOn state={state} store={store} /> : <WeighInsOff store={store} />}
      </div>
    </div>
  );
}
