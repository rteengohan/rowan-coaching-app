import { useState } from "react";
import { poundLoad } from "../../domain/pounds.ts";
import { Button } from "../../ui/index.ts";
import { MediaPreview } from "../../capture/MediaPreview.tsx";
import { SAMPLE_CLIP_REF } from "../../capture/media-store.ts";
import { ActionError, useAsyncAction } from "../../app/demo-helpers.tsx";
import type { DemoState, DemoStore } from "../../demo/store-contract.ts";
import { entriesFor, formatLoad, historyFor, makeSetEntry, prescriptionText, routinesFor, CoachingRuleError } from "../../domain/coaching.ts";
import type { CaptureContext, IsoDate, LoadUnit, Routine, RoutineExercise, SetEntry, Uuid } from "../../domain/types.ts";

/** The routine Coach Rowan assigned to this client: prescription, actual sets, and set-linked questions. */

const copy = {
  title: "Your plan from Coach Rowan",
  empty: "No routine assigned yet. When Coach Rowan assigns one, it shows up here.",
  prescribed: "Plan",
  actual: "You did",
  set: (n: number) => `Set ${n}`,
  reps: "Reps",
  load: "Load",
  unit: "Unit",
  save: "Save set",
  correct: "Correct",
  undo: "Undo",
  cancel: "Cancel",
  ask: "Ask about this set",
  askLabel: (ex: string, n: number) => `Ask Coach Rowan about ${ex}, set ${n}`,
  saveFailed: "That set didn't save. Your numbers are still here. Try again.",
  corrected: "corrected",
  history: "Earlier sessions",
  demoLabel: "Sample demonstration: a fictional bodyweight squat, not Coach Rowan and not this exact exercise.",
  explanation: "Why this exercise",
};

function SetRow(p: {
  store: DemoStore;
  routine: Routine;
  ex: RoutineExercise;
  index: number;
  clientId: Uuid;
  day: IsoDate;
  entry: SetEntry | undefined;
  onAsk(ctx: CaptureContext): void;
}) {
  const ex = poundLoad(p.ex);
  const entry = p.entry && poundLoad(p.entry);
  const [editing, setEditing] = useState(!entry);
  const [reps, setReps] = useState(entry ? String(entry.reps) : "");
  const [unit, setUnit] = useState<LoadUnit>(entry?.unit ?? ex.unit);
  const [load, setLoad] = useState(entry?.load != null ? String(entry.load) : ex.load != null ? String(ex.load) : "");
  const [error, setError] = useState("");
  const action = useAsyncAction();
  const n = p.index + 1;
  const tid = `${ex.id}-${p.index}`;

  function save() {
    setError("");
    let next: SetEntry;
    try {
      next = makeSetEntry(
        {
          day: p.day,
          clientId: p.clientId,
          routineId: p.routine.id,
          exerciseId: ex.id,
          setIndex: p.index,
          reps: reps === "" ? Number.NaN : Number(reps),
          load: unit === "bodyweight" ? null : load === "" ? null : Number(load),
          unit,
        },
        entry,
        new Date().toISOString(),
      );
    } catch (e) {
      setError(e instanceof CoachingRuleError ? e.message : copy.saveFailed);
      return;
    }
    return action.run(async () => {
      await p.store.upsert("setEntries", next);
      setEditing(false);
    }, copy.saveFailed);
  }

  return (
    <li className="set-row stack" data-testid="routine-set">
      <div className="cluster set-row__head">
        <strong>{copy.set(n)}</strong>
        <span className="muted">
          {copy.prescribed}: {ex.reps} · {formatLoad(ex.load, ex.unit)}
        </span>
      </div>
      {entry && !editing ? (
        <div className="cluster">
          <span data-testid={`routine-actual-${tid}`}>
            {copy.actual}: {entry.reps} × {formatLoad(entry.load, entry.unit)}
            {entry.correctedAt ? ` (${copy.corrected})` : ""}
          </span>
          <Button type="button" variant="secondary" data-testid={`routine-correct-${tid}`} onClick={() => setEditing(true)}>
            {copy.correct}
          </Button>
          <Button
            type="button"
            variant="ghost"
            data-testid={`routine-undo-${tid}`}
            disabled={action.busy}
            onClick={() =>
              void action.run(async () => {
                await p.store.remove("setEntries", entry.id);
                setEditing(true);
              }, copy.saveFailed)
            }
          >
            {copy.undo}
          </Button>
        </div>
      ) : (
        <div className="cluster set-row__inputs">
          <label className="mini-field">
            <span>{copy.reps}</span>
            <input type="number" inputMode="numeric" min={0} max={200} data-testid={`routine-reps-${tid}`} value={reps} onChange={(e) => setReps(e.target.value)} />
          </label>
          <label className="mini-field">
            <span>{copy.unit}</span>
            <select data-testid={`routine-unit-${tid}`} value={unit} onChange={(e) => setUnit(e.target.value as LoadUnit)}>
              <option value="lb">lb</option>
              <option value="bodyweight">bodyweight</option>
            </select>
          </label>
          {unit !== "bodyweight" ? (
            <label className="mini-field">
              <span>{copy.load}</span>
              <input type="number" inputMode="decimal" min={0} step="any" data-testid={`routine-load-${tid}`} value={load} onChange={(e) => setLoad(e.target.value)} />
            </label>
          ) : null}
          <Button type="button" variant="primary" data-testid={`routine-save-${tid}`} disabled={action.busy} onClick={() => void save()}>
            {copy.save}
          </Button>
          {entry ? (
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              {copy.cancel}
            </Button>
          ) : null}
        </div>
      )}
      {error ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : null}
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
      <Button
        type="button"
        variant="ghost"
        aria-label={copy.askLabel(ex.name, n)}
        data-testid={`routine-ask-${tid}`}
        onClick={() => p.onAsk({ routineId: p.routine.id, exerciseId: ex.id, exerciseName: ex.name, setNumber: n })}
      >
        {copy.ask}
      </Button>
    </li>
  );
}

export function AssignedRoutine(p: { state: DemoState; store: DemoStore; clientId: Uuid; today: IsoDate; onAsk(ctx: CaptureContext): void }) {
  const routines = routinesFor(p.state, p.clientId);
  return (
    <section className="card stack assigned-routine" aria-labelledby="assigned-title" data-testid="assigned-routine">
      <h2 id="assigned-title">{copy.title}</h2>
      {routines.length === 0 ? (
        <p className="state-empty" data-testid="assigned-empty">
          {copy.empty}
        </p>
      ) : (
        routines.map((r) => (
          <div key={r.id} className="stack">
            <h3>{r.title}</h3>
            {r.exercises.map((ex) => {
              const done = entriesFor(p.state, p.clientId, r.id, ex.id, p.today);
              const history = historyFor(p.state, p.clientId, r.id, ex.id, p.today);
              return (
                <article key={ex.id} className="stack routine-exercise" data-testid="assigned-exercise">
                  <h4>{ex.name}</h4>
                  <p className="muted">{prescriptionText(ex)}</p>
                  {ex.cue ? <p className="cue__text">{ex.cue}</p> : null}
                  {ex.explanation ? (
                    <details>
                      <summary>{copy.explanation}</summary>
                      <p>{ex.explanation}</p>
                    </details>
                  ) : null}
                  {ex.demo === "sample" ? (
                    <div className="clip">
                      <MediaPreview mediaRef={SAMPLE_CLIP_REF} kind="video" label={copy.demoLabel} />
                      <p className="clip__caption">{copy.demoLabel}</p>
                    </div>
                  ) : null}
                  <ol className="stack set-list">
                    {Array.from({ length: ex.sets }, (_, i) => (
                      <SetRow
                        key={`${p.today}-${r.id}-${ex.id}-${i}-${done.get(i)?.id ?? "none"}`}
                        store={p.store}
                        routine={r}
                        ex={ex}
                        index={i}
                        clientId={p.clientId}
                        day={p.today}
                        entry={done.get(i)}
                        onAsk={p.onAsk}
                      />
                    ))}
                  </ol>
                  {history.length ? (
                    <details>
                      <summary>{copy.history}</summary>
                      <ul>
                        {history.map((h) => (
                          <li key={h.day}>
                            {h.day}: {h.sets.map((s) => `${s.reps} × ${formatLoad(s.load, s.unit)}`).join(", ")}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </article>
              );
            })}
          </div>
        ))
      )}
    </section>
  );
}
