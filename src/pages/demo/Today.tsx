/*
 * Demo "Today" (client view). Wave 1, owner: Wren.
 *
 * Capture path (3 taps, no camera): Ask Rowan -> Use sample clip (inside Juno's CaptureSheet)
 * -> Send now. The draft is saved first under a client UUID, then shared, so a retry never
 * duplicates the item (D7). The Client/Coach switch is a demo VIEW, never authorization.
 *
 * Visual overhaul (Mira, 2026-12-10): Today opens on the current exercise (name, sets x reps,
 * coach cue, set logger) in the charcoal focal panel, with Ask Rowan and Coach Rowan's replies
 * attached to it, then the next call. Behaviour and data-testids are unchanged.
 *
 * Shared helpers (`useAsyncAction`, `ActionError`, `ViewSwitchNote`, `newId`) were moved to
 * src/app/demo-helpers.tsx during Wave 1 integration (Ines).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Field, Sheet } from "../../ui/index.ts";
import { CaptureSheet } from "../../capture/CaptureSheet.tsx";
import type { CaptureAttachment } from "../../capture/CaptureSheet.tsx";
import { MediaPreview } from "../../capture/MediaPreview.tsx";
import { ActionError, ViewSwitchNote, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import { DEMO_CLIENT_ID, seedWeek } from "../../demo/seed.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import { todayActions } from "../../domain/handoff.ts";
import type { CaptureContext, CaptureItem, Exercise, IsoDate, ShareMode, WorkoutLog } from "../../domain/types.ts";
import { contextLabel, entriesFor, routinesFor } from "../../domain/coaching.ts";
import { deleteMedia } from "../../capture/media-store.ts";
import { AssignedRoutine } from "./AssignedRoutine.tsx";
import { copy, dateIn, describeItem, formatDay, formatInstant, kindWord, partOfDay, zoneName } from "../../copy/strings.ts";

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

function ExerciseRow(p: {
  exercise: Exercise;
  workoutId: string;
  log: WorkoutLog | undefined;
  store: DemoStore;
  /** "current" renders the focal exercise card body (Mira); "row" is the compact session list. */
  variant?: "current" | "row";
  /** Rendered right after the set logger on the current card (the Ask Rowan action). */
  afterActions?: ReactNode;
}) {
  const { exercise, log, store, workoutId } = p;
  const variant = p.variant ?? "row";
  const action = useAsyncAction();
  const logId = useRef<string>(log?.id ?? newId());
  const done = Math.min(exercise.sets, Math.max(0, log?.completedSets ?? 0));
  const detail = [exercise.load, exercise.effort].filter(Boolean).join(" · ");
  const cue = copy.today.cues[exercise.name] ?? exercise.notes;
  const finished = done >= exercise.sets;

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

  const stepper = (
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
  );

  /* Set pips: one per prescribed set, filled when logged. Decorative; the count is the text. */
  const pips = (
    <ol className="pips" aria-hidden="true">
      {Array.from({ length: exercise.sets }, (_, i) => (
        <li key={i} className={i < done ? "pip is-done" : "pip"}>
          <span className="pip__n">{copy.home.previewSetLabel(i + 1)}</span>
          <span className="pip__v">{exercise.load ? `${exercise.load} × ${exercise.reps}` : exercise.reps}</span>
        </li>
      ))}
    </ol>
  );

  if (variant === "current") {
    return (
      <div className="exercise exercise--current stack" data-testid="exercise-row">
        <div className="exercise__info">
          <h2 className="exercise__name">{exercise.name}</h2>
          <p className="rx">
            <span className="rx__stat" aria-hidden="true">
              {exercise.sets} × {exercise.reps}
            </span>
            <span className="visually-hidden">{copy.today.exerciseSummary(exercise.sets, exercise.reps, exercise.load)}</span>
            {detail ? <span className="rx__detail">{detail}</span> : null}
          </p>
        </div>
        {stepper}
        <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
        {p.afterActions}
        {cue ? (
          <div className="cue">
            <p className="cue__label">{copy.today.cueLabel}</p>
            <p className="cue__text">{cue}</p>
          </div>
        ) : null}
        {pips}
      </div>
    );
  }

  return (
    <li className={finished ? "exercise stack is-done" : "exercise stack"} data-testid="exercise-row">
      <div className="exercise__info">
        <strong>
          {finished ? <span className="exercise__tick" aria-hidden="true">✓</span> : null}
          {exercise.name}
          {finished ? <span className="visually-hidden">, {copy.today.restDone}</span> : null}
        </strong>
        <span className="muted">{copy.today.exerciseSummary(exercise.sets, exercise.reps, exercise.load)}</span>
        {cue ? <span className="muted exercise__cue">{cue}</span> : null}
      </div>
      {stepper}
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </li>
  );
}

/* ---------- capture review (after "Use sample clip") ---------- */

interface PendingCapture {
  attachment: CaptureAttachment;
  draftId: string;
  /** The exercise and set the question is about, when asked from a set. */
  context?: CaptureContext;
  /** A recorded or chosen clip is saved privately on this device as soon as it's attached. */
  autoSaved?: boolean;
}

type ReviewOutcome = ShareMode | "draft" | "discarded";

function ReviewBody(p: { pending: PendingCapture; store: DemoStore; onDone(outcome: ReviewOutcome): void }) {
  const { attachment, draftId, context } = p.pending;
  const about = contextLabel(context);
  const [note, setNote] = useState("");
  const [createdAt] = useState(() => new Date().toISOString());
  const action = useAsyncAction();
  const shared = useRef(false);
  const lastOutcome = useRef<Exclude<ReviewOutcome, "discarded">>("send_now");
  const root = useRef<HTMLDivElement>(null);

  // The capture step's button disappears when this step replaces it, so move focus here
  // to keep keyboard and screen-reader users inside the open dialog.
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  /** Save the draft under the client UUID first, then share. Safe to call again after a failure. */
  function persist(outcome: Exclude<ReviewOutcome, "discarded">) {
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
          ...(context ? { context } : {}),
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
    <div className="stack" ref={root} tabIndex={-1}>
      {about ? (
        <p className="notice" data-testid="capture-about">
          About: <strong>{about}</strong>
        </p>
      ) : null}
      {p.pending.autoSaved ? (
        <p className="muted" data-testid="capture-autosaved">
          Saved privately on this device. Nothing is shared until you choose below.
        </p>
      ) : null}
      <div className="clip">
        <MediaPreview mediaRef={attachment.mediaRef} kind={attachment.kind} label={attachment.name} />
        <p className="clip__caption">
          {attachment.isSample ? `${copy.capture.sampleNotice} ` : ""}
          {copy.capture.clipCaption}
        </p>
      </div>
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
        {!attachment.isSample ? (
          <Button
            type="button"
            variant="danger"
            block
            data-testid="discard-capture"
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await p.store.discardDraft(draftId);
                await deleteMedia(attachment.mediaRef);
                p.onDone("discarded");
              }, copy.capture.failed)
            }
          >
            Discard this clip
          </Button>
        ) : null}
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
        <div className="clip">
          <MediaPreview mediaRef={item.mediaRef} kind={item.kind} label={kindWord(item.kind)} />
        </div>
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
  const [askContext, setAskContext] = useState<CaptureContext | null>(null);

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
  const clientDay = dateIn(now, tz);
  const plans = routinesFor(state, DEMO_CLIENT_ID);
  let shownTotal = 0, shownDone = 0;
  for (const plan of plans) {
    for (const exercise of plan.exercises) {
      const saved = entriesFor(state, DEMO_CLIENT_ID, plan.id, exercise.id, clientDay);
      shownTotal += exercise.sets;
      for (let i = 0; i < exercise.sets; ++i) if (saved.has(i)) shownDone++;
    }
  }
  const assigned = shownTotal > 0;
  if (!assigned) { shownTotal = totalSets; shownDone = doneSets; }
  const workoutFraction = shownTotal > 0 ? shownDone / shownTotal : 0;
  const cp = challengeProgress(challenge.startDate, challenge.endDate, dateIn(now, tz));

  const myItems = state.items.filter((i) => i.clientId === DEMO_CLIENT_ID);
  const drafts = myItems.filter((i) => i.status === "draft");
  const sharedItems = myItems.filter((i) => i.status === "shared");
  const actions = todayActions(state);
  const actionCount = actions.replies.length + actions.followUps.length + actions.flagged.length;

  // One Sheet (one <dialog>) for the whole capture flow: step 1 shows Juno's inline
  // CaptureSheet, step 2 swaps the same dialog's content to the review (Wave 1 integration).
  async function handleAttach(attachment: CaptureAttachment) {
    const draftId = newId();
    const context = askContext ?? undefined;
    let autoSaved = false;
    if (!attachment.isSample) {
      // Recorded or chosen clips are kept privately on this device straight away (a draft).
      try {
        await store.saveDraft({
          id: draftId,
          clientId: DEMO_CLIENT_ID,
          kind: attachment.kind,
          mediaRef: attachment.mediaRef,
          createdAt: new Date().toISOString(),
          ...(context ? { context } : {}),
        });
        autoSaved = true;
      } catch {
        autoSaved = false; // the review step can still save it
      }
    }
    setPending({ attachment, draftId, ...(context ? { context } : {}), autoSaved });
    setCaptureOpen(false);
  }

  function closeCapture() {
    setCaptureOpen(false);
    setPending(null);
    setAskContext(null);
  }

  function askAbout(ctx: CaptureContext) {
    setAskContext(ctx);
    setCaptureOpen(true);
  }

  function handleDone(outcome: ReviewOutcome) {
    setPending(null);
    setAskContext(null);
    setNotice(
      outcome === "discarded"
        ? "Discarded. The clip is deleted from this device."
        : outcome === "send_now"
        ? copy.capture.sentNotice
        : outcome === "save_for_call"
          ? copy.capture.savedForCallNotice
          : copy.capture.draftNotice,
    );
  }

  // The current exercise is the first one with sets left; when all are done, the last one.
  const current =
    workout.exercises.find((e) => Math.max(0, logsByExercise.get(e.id)?.completedSets ?? 0) < e.sets) ??
    workout.exercises[workout.exercises.length - 1];
  const otherSteps = actions.followUps.length + actions.flagged.length;
  // When every set is logged there is no "now": the card says the session is done and keeps Undo.
  const allDone = doneSets >= totalSets && totalSets > 0;

  return (
    <div className="page stack today">
      <header className="page-head today__head">
        <p className="eyebrow">{formatDay(now, tz)}</p>
        <h1>{copy.today.greeting(partOfDay(now, tz), firstName)}</h1>
        <div className="today__meters">
          <div className="meter">
            <span className="meter__bar" aria-hidden="true">
              <span style={{ inlineSize: `${Math.round(workoutFraction * 100)}%` }} />
            </span>
            <p data-testid="workout-progress">
              <span className="visually-hidden">{copy.today.setsDoneLabel(shownDone, shownTotal)}. </span>
              <span aria-hidden="true">{copy.today.setsDone(shownDone, shownTotal)}{assigned ? " in your plan" : ""}</span>
            </p>
          </div>
        </div>
      </header>

      <p role="status" data-testid="capture-notice" className={notice ? "notice" : "visually-hidden"}>
        {notice}
      </p>

      {assigned ? <AssignedRoutine state={state} store={store} clientId={DEMO_CLIENT_ID} today={clientDay} onAsk={askAbout} /> : null}
      {current ? (
        <section className="current ink stack" aria-label={copy.today.workoutTitle}>
          <p className="eyebrow ink__eyebrow">
            {assigned ? "Optional sample workout · " + workout.title : allDone ? copy.today.sessionDoneEyebrow(workout.title) : copy.today.nowEyebrow(workout.title)}
          </p>
          <ExerciseRow
            key={`${state.version}-${current.id}`}
            variant="current"
            exercise={current}
            workoutId={workout.id}
            log={logsByExercise.get(current.id)}
            store={store}
            afterActions={
              <div className="ask-rowan stack">
            <Button
              type="button"
              variant="primary"
              block
              data-testid="ask-rowan"
              onClick={() => {
                setAskContext(null);
                setCaptureOpen(true);
              }}
            >
              {copy.today.askRowan}
            </Button>
            <p>
              {copy.today.askHint} {copy.today.askAbout(current.name)}
            </p>
          </div>

            }
          />
        </section>
      ) : null}

      {!assigned ? <AssignedRoutine state={state} store={store} clientId={DEMO_CLIENT_ID} today={clientDay} onAsk={askAbout} /> : null}

      {actions.replies.length > 0 ? (
        <section className="card stack replies-card" aria-labelledby="replies-title">
          <h2 id="replies-title">{copy.today.repliesTitle(coach.name)}</h2>
          <p className="muted">{copy.today.repliesHelp}</p>
              <ul className="stack">
                {actions.replies.map((reply) => {
                  const source = state.items.find((i) => i.id === reply.itemId);
                  return (
                    <li key={reply.id} data-testid="today-coach-action" className="reply">
                      <strong className="reply__tag">{copy.today.replyTag}</strong>
                      <p className="reply__text">{reply.text}</p>
                      {source ? (
                        <p className="reply__about">{copy.today.replyAbout(describeItem(source.kind, source.note))}</p>
                      ) : null}
                      {source?.mediaRef && source.kind !== "text" ? (
                        <div className="clip">
                          <MediaPreview mediaRef={source.mediaRef} kind={source.kind} label={kindWord(source.kind)} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
        </section>
      ) : null}

      <Card title={copy.today.nextCallTitle} className="stack next-call" as="section">
        <p data-testid="next-call-time" className="next-call__time">
          <strong>{formatInstant(nextCall.startUtc, tz)}</strong>
        </p>
        <p className="muted">
          {nextCall.title}, {copy.today.nextCallLength(nextCall.durationMinutes)}
        </p>
        <p className="muted">{copy.today.nextCallZone(zoneName(tz))}</p>
        <p>
          <Link to="/demo/agenda">{copy.today.nextCallAgenda}</Link>
        </p>
      </Card>

      <Card title={copy.today.coachCardTitle(coach.name)} className="stack">
        {actionCount === 0 ? (
          <div className="stack state-empty" data-testid="coach-empty">
            <strong>{copy.today.coachEmptyTitle}</strong>
            <p>{copy.today.coachEmptyBody}</p>
          </div>
        ) : otherSteps === 0 ? (
          <p className="muted">{copy.today.coachNextStepsOnly}</p>
        ) : (
          <ul className="stack">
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

      <Card title={workout.title} eyebrow={copy.today.restTitle} className="stack session">
        <p className="muted">{doneSets >= totalSets && totalSets > 0 ? copy.today.allDone : copy.today.keepGoing}</p>
        <div className="meter session__challenge">

            <span className="meter__bar" aria-hidden="true">
              <span style={{ inlineSize: `${Math.round(cp.fraction * 100)}%` }} />
            </span>
            <p>
              {challenge.title}
              {": "}
              <span className="muted">
                {cp.phase === "during"
                  ? copy.today.challengeDay(cp.day, cp.total)
                  : cp.phase === "before"
                    ? copy.today.challengeBefore(challenge.startDate)
                    : copy.today.challengeAfter}
              </span>
            </p>
          </div>

        <ul className="stack exercise-list">
          {workout.exercises
            .filter((exercise) => exercise.id !== current?.id)
            .map((exercise) => (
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

      <Card title={copy.today.draftsTitle} className="stack">
        <p className="muted">{copy.today.draftsHelp}</p>
        {drafts.length === 0 ? (
          <p data-testid="drafts-empty" className="state-empty">{copy.today.draftsEmpty}</p>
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
          <p className="state-empty">{copy.today.sharedEmpty}</p>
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

      <Sheet
        open={captureOpen || pending !== null}
        onClose={closeCapture}
        title={pending ? copy.capture.title : copy.capture.pickTitle}
      >
        {pending ? (
          <ReviewBody key={pending.draftId} pending={pending} store={store} onDone={handleDone} />
        ) : (
          <CaptureSheet open={captureOpen} onClose={closeCapture} onAttach={(a) => void handleAttach(a)} />
        )}
      </Sheet>
    </div>
  );
}
