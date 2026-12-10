/*
 * Demo "Today" (client view). Wave 1, owner: Wren.
 *
 * Capture path (3 taps, no camera): Ask Rowan -> Use sample clip (inside Juno's CaptureSheet)
 * -> Send now. The draft is saved first under a client UUID, then shared, so a retry never
 * duplicates the item (D7). The Client/Coach switch is a demo VIEW, never authorization.
 *
 * This file also exports three small helpers shared by the other demo pages and the shell:
 * `useAsyncAction`, `ActionError` and `newId`. Ines may move them to a shared module.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Field, ProgressRing, Sheet } from "../../ui/index.ts";
import { CaptureSheet } from "../../capture/CaptureSheet.tsx";
import type { CaptureAttachment } from "../../capture/CaptureSheet.tsx";
import { MediaPreview } from "../../capture/MediaPreview.tsx";
import { DEMO_CLIENT_ID, seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import { todayActions } from "../../domain/handoff.ts";
import type { CaptureItem, Exercise, IsoDate, ShareMode, WorkoutLog } from "../../domain/types.ts";
import { copy, dateIn, describeItem, formatDay, formatInstant, kindWord, partOfDay, zoneName } from "../../copy/strings.ts";

/* ---------- shared helpers ---------- */

/** A fresh UUID. Falls back when `crypto.randomUUID` is missing (older Safari, insecure origin). */
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface AsyncAction {
  busy: boolean;
  error: string | null;
  /** Runs `fn`. Resolves true on success, false on failure (and sets `error` to `failMessage`). */
  run(fn: () => Promise<void>, failMessage?: string): Promise<boolean>;
  /** Re-runs the last `fn` passed to `run`. */
  retry(): Promise<boolean>;
  clearError(): void;
}

/** Busy, error and retry state for one async action. Safe if the component unmounts mid-flight. */
export function useAsyncAction(): AsyncAction {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const last = useRef<{ fn: () => Promise<void>; failMessage: string } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<void>, failMessage: string = copy.errors.generic) => {
    last.current = { fn, failMessage };
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch {
      if (mounted.current) setError(failMessage);
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const retry = useCallback(async () => {
    const previous = last.current;
    if (!previous) return false;
    return run(previous.fn, previous.failMessage);
  }, [run]);

  const clearError = useCallback(() => setError(null), []);

  return { busy, error, run, retry, clearError };
}

export function ActionError(p: { message: string | null; onRetry(): void; busy: boolean }) {
  if (!p.message) return null;
  return (
    <div role="alert" className="inline-error stack">
      <p>{p.message}</p>
      <Button type="button" variant="secondary" onClick={p.onRetry} disabled={p.busy}>
        {copy.errors.retry}
      </Button>
    </div>
  );
}

/** A gentle "you're in the other demo view" note with one button. Demo view, not security. */
export function ViewSwitchNote(p: { title: string; body: string; buttonLabel: string; onSwitch(): Promise<void> }) {
  const action = useAsyncAction();
  return (
    <Card title={p.title} className="stack">
      <p>{p.body}</p>
      <Button
        type="button"
        variant="primary"
        disabled={action.busy}
        onClick={() => void action.run(p.onSwitch, copy.demoBar.switchFailed)}
      >
        {p.buttonLabel}
      </Button>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </Card>
  );
}

/* ---------- challenge progress ---------- */

function dayNumber(iso: IsoDate): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000;
}

interface ChallengeProgress {
  phase: "before" | "during" | "after";
  day: number;
  total: number;
  fraction: number;
}

function challengeProgress(startDate: IsoDate, endDate: IsoDate, today: IsoDate): ChallengeProgress {
  const start = dayNumber(startDate);
  const end = dayNumber(endDate);
  const now = dayNumber(today);
  const total = Math.max(1, Math.round(end - start) + 1);
  if (now < start) return { phase: "before", day: 0, total, fraction: 0 };
  if (now > end) return { phase: "after", day: total, total, fraction: 1 };
  const day = Math.round(now - start) + 1;
  return { phase: "during", day, total, fraction: Math.min(1, day / total) };
}

/* ---------- client-facing status of a shared item ---------- */

function clientStatus(state: DemoState, item: CaptureItem): string {
  const actions = state.coachActions.filter((a) => a.itemId === item.id);
  if (actions.some((a) => a.kind === "reply")) return copy.today.statusAnswered;
  if (actions.some((a) => a.kind === "flag_for_call")) return copy.today.statusOnCallList;
  if (item.shareMode === "save_for_call") return copy.today.statusSavedForCall;
  return copy.today.statusSent;
}

/* ---------- workout ---------- */

function ExerciseRow(p: { exercise: Exercise; workoutId: string; log: WorkoutLog | undefined; store: DemoStore }) {
  const { exercise, log, store, workoutId } = p;
  const action = useAsyncAction();
  const logId = useRef<string>(log?.id ?? newId());
  const done = Math.min(exercise.sets, Math.max(0, log?.completedSets ?? 0));

  function save(next: number) {
    const record: WorkoutLog = {
      id: logId.current,
      clientId: DEMO_CLIENT_ID,
      workoutId,
      exerciseId: exercise.id,
      completedSets: next,
      loggedAt: new Date().toISOString(),
      ...(log?.notes ? { notes: log.notes } : {}),
    };
    return action.run(async () => {
      await store.upsert("workoutLogs", record);
    }, copy.today.logFailed);
  }

  return (
    <li className="exercise stack" data-testid="exercise-row">
      <div className="exercise__info">
        <strong>{exercise.name}</strong>
        <span className="muted">{copy.today.exerciseSummary(exercise.sets, exercise.reps, exercise.load)}</span>
        {exercise.notes ? <span className="muted">{exercise.notes}</span> : null}
      </div>
      <div className="cluster stepper" role="group" aria-label={copy.today.setGroupLabel(exercise.name)}>
        <Button
          type="button"
          variant="ghost"
          aria-label={copy.today.undoSetLabel(exercise.name)}
          data-testid="set-undo"
          disabled={action.busy || done <= 0}
          onClick={() => void save(done - 1)}
        >
          {copy.today.undoSet}
        </Button>
        <span className="stepper__count" data-testid="set-count" aria-live="polite">
          {copy.today.setCount(done, exercise.sets)}
        </span>
        <Button
          type="button"
          variant="secondary"
          aria-label={copy.today.logSetLabel(exercise.name)}
          data-testid="set-log"
          disabled={action.busy || done >= exercise.sets}
          onClick={() => void save(done + 1)}
        >
          {copy.today.logSet}
        </Button>
      </div>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </li>
  );
}

/* ---------- capture review (after "Use sample clip") ---------- */

interface PendingCapture {
  attachment: CaptureAttachment;
  draftId: string;
}

type ReviewOutcome = ShareMode | "draft";

function ReviewBody(p: { pending: PendingCapture; store: DemoStore; onDone(outcome: ReviewOutcome): void }) {
  const { attachment, draftId } = p.pending;
  const [note, setNote] = useState("");
  const [createdAt] = useState(() => new Date().toISOString());
  const action = useAsyncAction();
  const shared = useRef(false);
  const lastOutcome = useRef<ReviewOutcome>("send_now");

  /** Save the draft under the client UUID first, then share. Safe to call again after a failure. */
  function persist(outcome: ReviewOutcome) {
    lastOutcome.current = outcome;
    const trimmed = note.trim();
    return action.run(async () => {
      if (!shared.current) {
        await p.store.saveDraft({
          id: draftId,
          clientId: DEMO_CLIENT_ID,
          kind: attachment.kind,
          mediaRef: attachment.mediaRef,
          createdAt,
          ...(trimmed ? { note: trimmed } : {}),
        });
      }
      if (outcome !== "draft") {
        await p.store.shareItem(draftId, outcome);
        shared.current = true;
      }
      p.onDone(outcome);
    }, copy.capture.failed);
  }

  return (
    <div className="stack">
      <MediaPreview mediaRef={attachment.mediaRef} kind={attachment.kind} label={attachment.name} />
      {attachment.isSample ? <p className="muted">{copy.capture.sampleNotice}</p> : null}
      <Field label={copy.capture.noteLabel} hint={copy.capture.noteHint}>
        <textarea
          data-testid="capture-note"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <div className="stack">
        <Button
          type="button"
          variant="primary"
          block
          data-testid="share-send-now"
          disabled={action.busy}
          onClick={() => void persist("send_now")}
        >
          {action.busy ? copy.capture.busy : copy.capture.sendNow}
        </Button>
        <p className="muted">{copy.capture.sendNowHint}</p>
        <Button
          type="button"
          variant="secondary"
          block
          data-testid="share-save-for-call"
          disabled={action.busy}
          onClick={() => void persist("save_for_call")}
        >
          {copy.capture.saveForCall}
        </Button>
        <p className="muted">{copy.capture.saveForCallHint}</p>
        <Button
          type="button"
          variant="ghost"
          block
          data-testid="save-draft"
          disabled={action.busy}
          onClick={() => void persist("draft")}
        >
          {copy.capture.saveDraft}
        </Button>
        <p className="muted">{copy.capture.saveDraftHint}</p>
      </div>
      <ActionError message={action.error} onRetry={() => void persist(lastOutcome.current)} busy={action.busy} />
    </div>
  );
}

/* ---------- drafts ---------- */

function DraftRow(p: { item: CaptureItem; store: DemoStore }) {
  const { item, store } = p;
  const action = useAsyncAction();
  const what = describeItem(item.kind, item.note);

  function share(mode: ShareMode) {
    return action.run(async () => {
      await store.shareItem(item.id, mode);
    }, copy.today.draftShareFailed);
  }

  return (
    <li className="stack" data-testid="draft-item">
      <div>
        <strong>{what}</strong>
        <p className="muted">{copy.today.draftsPrivate}</p>
      </div>
      {item.mediaRef && item.kind !== "text" ? (
        <MediaPreview mediaRef={item.mediaRef} kind={item.kind} label={kindWord(item.kind)} />
      ) : null}
      <div className="cluster">
        <Button
          type="button"
          variant="secondary"
          data-testid="draft-send-now"
          aria-label={copy.today.draftShareLabel(copy.today.draftSendNow, what)}
          disabled={action.busy}
          onClick={() => void share("send_now")}
        >
          {copy.today.draftSendNow}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-testid="draft-save-for-call"
          aria-label={copy.today.draftShareLabel(copy.today.draftSaveForCall, what)}
          disabled={action.busy}
          onClick={() => void share("save_for_call")}
        >
          {copy.today.draftSaveForCall}
        </Button>
      </div>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </li>
  );
}

/* ---------- the page ---------- */

export function Today() {
  const { state, store } = useDemo();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [pending, setPending] = useState<PendingCapture | null>(null);
  const [notice, setNotice] = useState("");

  if (!state) {
    return (
      <div className="page stack">
        <h1>{copy.today.loadingTitle}</h1>
        <p role="status">{copy.errors.loading}</p>
      </div>
    );
  }

  if (state.role === "coach") {
    return (
      <div className="page stack">
        <h1>{copy.today.loadingTitle}</h1>
        <ViewSwitchNote
          title={copy.today.roleNoteTitle}
          body={copy.today.roleNoteBody}
          buttonLabel={copy.today.roleNoteButton}
          onSwitch={() => store.setRole("client")}
        />
      </div>
    );
  }

  const { client, coach, workout, challenge, nextCall } = seedWeek;
  const tz = client.tz;
  const now = new Date();
  const firstName = client.name.split(" ")[0] ?? client.name;

  const logsByExercise = new Map<string, WorkoutLog>();
  for (const log of state.workoutLogs) {
    if (log.workoutId !== workout.id || !log.exerciseId) continue;
    const current = logsByExercise.get(log.exerciseId);
    if (!current || current.loggedAt <= log.loggedAt) logsByExercise.set(log.exerciseId, log);
  }
  const totalSets = workout.exercises.reduce((sum, e) => sum + e.sets, 0);
  const doneSets = workout.exercises.reduce(
    (sum, e) => sum + Math.min(e.sets, Math.max(0, logsByExercise.get(e.id)?.completedSets ?? 0)),
    0,
  );
  const workoutFraction = totalSets > 0 ? doneSets / totalSets : 0;
  const cp = challengeProgress(challenge.startDate, challenge.endDate, dateIn(now, tz));

  const myItems = state.items.filter((i) => i.clientId === DEMO_CLIENT_ID);
  const drafts = myItems.filter((i) => i.status === "draft");
  const sharedItems = myItems.filter((i) => i.status === "shared");
  const actions = todayActions(state);
  const actionCount = actions.replies.length + actions.followUps.length + actions.flagged.length;

  function handleAttach(attachment: CaptureAttachment) {
    setCaptureOpen(false);
    setPending({ attachment, draftId: newId() });
  }

  function handleDone(outcome: ReviewOutcome) {
    setPending(null);
    setNotice(
      outcome === "send_now"
        ? copy.capture.sentNotice
        : outcome === "save_for_call"
          ? copy.capture.savedForCallNotice
          : copy.capture.draftNotice,
    );
  }

  return (
    <div className="page stack">
      <header className="stack">
        <h1>{copy.today.greeting(partOfDay(now, tz), firstName)}</h1>
        <p className="muted">{formatDay(now, tz)}</p>
      </header>

      <p role="status" data-testid="capture-notice" className={notice ? "notice" : "visually-hidden"}>
        {notice}
      </p>

      <Card title={workout.title} eyebrow={copy.today.workoutTitle} className="stack">
        <div className="cluster progress-row">
          <div className="progress-item">
            <ProgressRing value={workoutFraction} label={copy.today.setsDoneLabel(doneSets, totalSets)} />
            <p data-testid="workout-progress">{copy.today.setsDone(doneSets, totalSets)}</p>
          </div>
          <div className="progress-item">
            <ProgressRing
              value={cp.fraction}
              label={
                cp.phase === "during"
                  ? copy.today.challengeLabel(challenge.title, cp.day, cp.total)
                  : `${challenge.title}: ${cp.phase === "before" ? copy.today.challengeBefore(challenge.startDate) : copy.today.challengeAfter}`
              }
            />
            <p>
              {challenge.title}
              <br />
              <span className="muted">
                {cp.phase === "during"
                  ? copy.today.challengeDay(cp.day, cp.total)
                  : cp.phase === "before"
                    ? copy.today.challengeBefore(challenge.startDate)
                    : copy.today.challengeAfter}
              </span>
            </p>
          </div>
        </div>

        <p className="muted">{doneSets >= totalSets && totalSets > 0 ? copy.today.allDone : copy.today.keepGoing}</p>

        <div className="ask-rowan stack">
          <Button
            type="button"
            variant="primary"
            block
            data-testid="ask-rowan"
            onClick={() => setCaptureOpen(true)}
          >
            {copy.today.askRowan}
          </Button>
          <p className="muted">{copy.today.askHint}</p>
        </div>

        <ul className="stack exercise-list">
          {workout.exercises.map((exercise) => (
            <ExerciseRow
              key={`${state.version}-${exercise.id}`}
              exercise={exercise}
              workoutId={workout.id}
              log={logsByExercise.get(exercise.id)}
              store={store}
            />
          ))}
        </ul>
      </Card>

      <Card title={copy.today.coachCardTitle(coach.name)} className="stack">
        {actionCount === 0 ? (
          <div className="stack" data-testid="coach-empty">
            <strong>{copy.today.coachEmptyTitle}</strong>
            <p>{copy.today.coachEmptyBody}</p>
          </div>
        ) : (
          <ul className="stack">
            {actions.replies.map((reply) => {
              const source = state.items.find((i) => i.id === reply.itemId);
              return (
                <li key={reply.id} data-testid="today-coach-action">
                  <strong>{copy.today.replyTag}</strong>
                  <p>{reply.text}</p>
                  {source ? <p className="muted">{copy.today.replyAbout(describeItem(source.kind, source.note))}</p> : null}
                </li>
              );
            })}
            {actions.followUps.map((followUp) => (
              <li key={followUp.id} data-testid="today-coach-action">
                <strong>{copy.today.followUpTag}</strong>
                <p>{followUp.text}</p>
              </li>
            ))}
            {actions.flagged.map((item) => (
              <li key={item.id} data-testid="today-coach-action">
                <strong>{copy.today.flaggedTag}</strong>
                <p>{describeItem(item.kind, item.note)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={copy.today.nextCallTitle} className="stack" as="section">
        <p data-testid="next-call-time">
          <strong>{formatInstant(nextCall.startUtc, tz)}</strong>
        </p>
        <p className="muted">
          {nextCall.title}, {copy.today.nextCallLength(nextCall.durationMinutes)}
        </p>
        <p className="muted">{copy.today.nextCallZone(zoneName(tz))}</p>
        <Link to="/demo/agenda">{copy.today.nextCallAgenda}</Link>
      </Card>

      <Card title={copy.today.draftsTitle} className="stack">
        <p className="muted">{copy.today.draftsHelp}</p>
        {drafts.length === 0 ? (
          <p data-testid="drafts-empty">{copy.today.draftsEmpty}</p>
        ) : (
          <ul className="stack">
            {drafts.map((item) => (
              <DraftRow key={item.id} item={item} store={store} />
            ))}
          </ul>
        )}
      </Card>

      <Card title={copy.today.sharedTitle} className="stack">
        {sharedItems.length === 0 ? (
          <p>{copy.today.sharedEmpty}</p>
        ) : (
          <ul className="stack">
            {sharedItems.map((item) => (
              <li key={item.id} data-testid="shared-item">
                <strong>{describeItem(item.kind, item.note)}</strong>
                <p className="muted">{clientStatus(state, item)}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CaptureSheet open={captureOpen} onClose={() => setCaptureOpen(false)} onAttach={handleAttach} />

      <Sheet open={pending !== null} onClose={() => setPending(null)} title={copy.capture.title}>
        {pending ? <ReviewBody key={pending.draftId} pending={pending} store={store} onDone={handleDone} /> : null}
      </Sheet>
    </div>
  );
}
