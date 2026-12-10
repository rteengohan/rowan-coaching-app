import { useState } from "react";
import { poundLoad } from "../../domain/pounds.ts";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import { PILOT_CLIENTS } from "../../demo/seed.ts";
import { ActionError, ViewSwitchNote, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import { prescriptionText, validateRoutine } from "../../domain/coaching.ts";
import type { LoadUnit, Routine, RoutineExercise } from "../../domain/types.ts";

/** Coach view: create or edit a routine and assign it to one client (fictional pilot). */

const copy = {
  title: "Routines",
  lede: "Write the plan once, then assign it to one client. They see it on Today and log what they actually did, set by set.",
  sample: "Sample week: the clients are fictional and everything stays in this browser.",
  newRoutine: "New routine",
  edit: "Edit",
  name: "Routine name",
  assign: "Assign to",
  unassigned: "Not assigned yet",
  exercise: (n: number) => `Exercise ${n}`,
  exName: "Exercise",
  sets: "Sets",
  reps: "Reps",
  load: "Load",
  unit: "Unit",
  cue: "Coach cue (optional)",
  explanation: "Explanation (optional)",
  demo: "Show the sample demonstration clip (a fictional bodyweight squat, labelled as a sample)",
  addExercise: "Add exercise",
  removeExercise: "Remove",
  save: "Save routine",
  saved: (who: string) => `Saved. ${who === "" ? "Assign it when you're ready." : `${who} will see it on Today.`}`,
  saveFailed: "That didn't save. Your edits are still here. Try again.",
  listTitle: "Your routines",
  empty: "No routines yet. Start one above.",
  assignedTo: (who: string) => `Assigned to ${who}`,
  roleTitle: "Routines are a coach tool",
  roleBody: "Switch to Coach view to write and assign routines. In Client view, your assigned routine is on Today.",
  roleButton: "Switch to Coach view",
};

function blankExercise(): RoutineExercise {
  return { id: newId(), name: "", sets: 3, reps: "8-10", load: null, unit: "lb" };
}

function blankRoutine(): Routine {
  return { id: newId(), title: "", assignedTo: null, exercises: [blankExercise()], updatedAt: new Date().toISOString() };
}

const nameOf = (id: string | null) => PILOT_CLIENTS.find((c) => c.id === id)?.name ?? "";

function Editor(p: { initial: Routine; store: DemoStore; onSaved(r: Routine): void }) {
  const [r, setR] = useState<Routine>(p.initial);
  const [errors, setErrors] = useState<string[]>([]);
  const action = useAsyncAction();
  const setEx = (i: number, patch: Partial<RoutineExercise>) =>
    setR((cur) => ({ ...cur, exercises: cur.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)) }));

  function save() {
    const next = { ...r, title: r.title.trim(), updatedAt: new Date().toISOString() };
    const errs = validateRoutine(next);
    setErrors(errs);
    if (errs.length) return;
    return action.run(async () => {
      await p.store.upsert("routines", next);
      p.onSaved(next);
    }, copy.saveFailed);
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label={copy.name}>
        <input data-testid="routine-title" value={r.title} onChange={(e) => setR({ ...r, title: e.target.value })} />
      </Field>
      <Field label={copy.assign}>
        <select data-testid="routine-assign" value={r.assignedTo ?? ""} onChange={(e) => setR({ ...r, assignedTo: e.target.value || null })}>
          <option value="">{copy.unassigned}</option>
          {PILOT_CLIENTS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {r.exercises.map((e, i) => (
        <fieldset key={e.id} className="stack routine-ex" data-testid="routine-exercise">
          <legend>{copy.exercise(i + 1)}</legend>
          <Field label={copy.exName}>
            <input data-testid={`routine-ex-name-${i}`} value={e.name} onChange={(ev) => setEx(i, { name: ev.target.value })} />
          </Field>
          <div className="cluster">
            <Field label={copy.sets}>
              <input type="number" inputMode="numeric" min={1} max={10} data-testid={`routine-ex-sets-${i}`} value={e.sets} onChange={(ev) => setEx(i, { sets: Number(ev.target.value) })} />
            </Field>
            <Field label={copy.reps}>
              <input data-testid={`routine-ex-reps-${i}`} value={e.reps} onChange={(ev) => setEx(i, { reps: ev.target.value })} />
            </Field>
            <Field label={copy.unit}>
              <select
                data-testid={`routine-ex-unit-${i}`}
                value={e.unit}
                onChange={(ev) => {
                  const unit = ev.target.value as LoadUnit;
                  setEx(i, { unit, ...(unit === "bodyweight" ? { load: null } : {}) });
                }}
              >
                <option value="lb">lb</option>
                <option value="bodyweight">bodyweight</option>
              </select>
            </Field>
            {e.unit !== "bodyweight" ? (
              <Field label={copy.load}>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  data-testid={`routine-ex-load-${i}`}
                  value={e.load ?? ""}
                  onChange={(ev) => setEx(i, { load: ev.target.value === "" ? null : Number(ev.target.value) })}
                />
              </Field>
            ) : null}
          </div>
          <Field label={copy.cue}>
            <input value={e.cue ?? ""} onChange={(ev) => setEx(i, ev.target.value ? { cue: ev.target.value } : { cue: undefined })} />
          </Field>
          <Field label={copy.explanation}>
            <textarea rows={2} value={e.explanation ?? ""} onChange={(ev) => setEx(i, ev.target.value ? { explanation: ev.target.value } : { explanation: undefined })} />
          </Field>
          <label className="cluster check">
            <input type="checkbox" checked={e.demo === "sample"} onChange={(ev) => setEx(i, ev.target.checked ? { demo: "sample" } : { demo: undefined })} />
            <span>{copy.demo}</span>
          </label>
          {r.exercises.length > 1 ? (
            <Button type="button" variant="ghost" onClick={() => setR({ ...r, exercises: r.exercises.filter((_, j) => j !== i) })}>
              {copy.removeExercise}
            </Button>
          ) : null}
        </fieldset>
      ))}
      <Button type="button" variant="secondary" data-testid="routine-add-exercise" onClick={() => setR({ ...r, exercises: [...r.exercises, blankExercise()] })}>
        {copy.addExercise}
      </Button>
      {errors.length ? (
        <ul className="inline-error" role="alert" data-testid="routine-errors">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <Button type="submit" variant="primary" data-testid="routine-save" disabled={action.busy}>
        {copy.save}
      </Button>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </form>
  );
}

export function Routines(p: { store?: DemoStore } = {}) {
  const { state, store } = useDemo(p.store);
  const [editing, setEditing] = useState<Routine | null>(null);
  const [notice, setNotice] = useState("");
  if (!state) return <div className="page stack"><h1>{copy.title}</h1></div>;
  if (state.role !== "coach") {
    return (
      <div className="page stack">
        <h1>{copy.title}</h1>
        <ViewSwitchNote title={copy.roleTitle} body={copy.roleBody} buttonLabel={copy.roleButton} onSwitch={() => store.setRole("coach")} />
      </div>
    );
  }
  const draft = editing ?? null;
  return (
    <div className="page stack">
      <header className="page-head">
        <h1>{copy.title}</h1>
        <p className="lede">{copy.lede}</p>
        <p className="muted">
          {copy.sample} <StatusBadge label="Sandbox/Test" />
        </p>
      </header>
      <p role="status" data-testid="routine-notice" className={notice ? "notice" : "visually-hidden"}>
        {notice}
      </p>
      <Card title={draft && state.routines.some((r) => r.id === draft.id) ? copy.edit : copy.newRoutine}>
        <Editor
          key={draft?.id ?? "new"}
          initial={draft ?? blankRoutine()}
          store={store}
          onSaved={(r) => {
            setEditing(null);
            setNotice(copy.saved(nameOf(r.assignedTo)));
          }}
        />
      </Card>
      <Card title={copy.listTitle}>
        {state.routines.length === 0 ? (
          <p className="state-empty">{copy.empty}</p>
        ) : (
          <ul className="stack">
            {state.routines.map((r) => (
              <li key={r.id} className="stack" data-testid="routine-item">
                <strong>{r.title}</strong>
                <span className="muted">{r.assignedTo ? copy.assignedTo(nameOf(r.assignedTo)) : copy.unassigned}</span>
                <ul className="muted">
                  {r.exercises.map((e) => (
                    <li key={e.id}>
                      {e.name}: {prescriptionText(e)}
                    </li>
                  ))}
                </ul>
                <Button type="button" variant="secondary" onClick={() => setEditing({ ...r, exercises: r.exercises.map(poundLoad) })}>
                  {copy.edit}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
