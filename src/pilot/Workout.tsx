import { useEffect, useMemo, useRef, useState } from "react";
import Capture from "./Capture";
import type { SetContext } from "./planner";
import "./workout.css";

type Target = { sets: number; reps: string; load?: string; cue?: string };
type Props = {
  scope: string;
  day: string;
  eventId: string;
  title: string;
  exercises: string[];
  targets?: Target[];
  onBack: () => void;
  onAsk: (question: string) => void;
  onAskSet?: (context: SetContext) => void;
};

type Row = { lb: string; reps: string; done: boolean };
type Lift = { id: string; name: string; sets: Row[]; media: string[]; note: string; target?: Target };
type Session = { lifts: Lift[]; finished: boolean; restEnds: number };
type History = Map<string, { day: string; sets: Row[] }>;
const row = (): Row => ({ lb: "", reps: "", done: false });
const lift = (name: string, id: string, target?: Target): Lift => ({
  name, id, sets: Array.from({ length: Math.max(1, Math.min(100, target?.sets || 3)) }, row), media: [], note: "", target,
});
const timed = (ex: Lift) => /\d\s*(s|seconds?|secs?)\b/i.test(ex.target?.reps ?? "");
const historyKey = (ex: Lift) => normal(ex.name) + (timed(ex) ? "/seconds" : "/reps");
const namespace = (scope: string) => "jkr.gym.1/" + encodeURIComponent(scope) + "/";
const keyFor = (scope: string, day: string, eventId: string) =>
  namespace(scope) + day + "/" + encodeURIComponent(eventId);
const normal = (name: string) => name.toLowerCase().trim().replace(/\s+/g, " ");
const valid = (set: Row) => /^\d+(\.\d+)?$/.test(set.lb) && Number.isFinite(+set.lb)
  && /^\d+$/.test(set.reps) && +set.reps > 0 && Number.isSafeInteger(+set.reps);
const format = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-US", {
  weekday: "short", month: "short", day: "numeric",
});
const asText = (set: Row) => (+set.lb === 0 ? "BW" : set.lb) + " × " + set.reps;

function read(key: string): Session | undefined {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return;
    const data = JSON.parse(saved) as Session;
    if (Array.isArray(data.lifts) && data.lifts.every(ex =>
      typeof ex.name === "string" && typeof ex.note === "string" && Array.isArray(ex.sets)
      && ex.sets.every(s => typeof s.lb === "string" && typeof s.reps === "string" && (!s.done || valid(s)))
      && Array.isArray(ex.media) && ex.media.every(ref => typeof ref === "string"))) return data;
  } catch { /* The session remains usable when storage is disabled. */ }
}

export function workoutStatus(scope: string, day: string, eventId: string): "new" | "active" | "done" {
  const data = read(keyFor(scope, day, eventId));
  return !data ? "new" : data.finished ? "done" : "active";
}

/** Only this exercise's clips are eligible. A stored note is never authority to open a blob. */
export function clipsForSet(scope: string, day: string, context: SetContext) {
  const session = read(keyFor(scope, day, context.eventId));
  const ex = session?.lifts.find(lift => lift.id === context.liftId && lift.name === context.exercise);
  const prefix = "jkr/v1/" + encodeURIComponent(scope) + "/clip/";
  return ex?.media.filter(ref => ref.startsWith(prefix) && /^[a-zA-Z0-9-]+$/.test(ref.slice(prefix.length))) ?? [];
}

function AskSet({ex, eventId, onAskSet, unsaved}: {
  ex: Lift; eventId: string; onAskSet: (context: SetContext) => void; unsaved: boolean;
}) {
  const [choice, choose] = useState(0);
  const completed = ex.sets.flatMap((s, i) => {
    if (!s.done || !valid(s)) return [];
    const weight = Number(s.lb) === 0 ? "Bodyweight" : s.lb + " lb";
    const effort = weight + " × " + s.reps + (timed(ex) ? " sec" : Number(s.reps) === 1 ? " rep" : " reps");
    return [{eventId, liftId: ex.id, exercise: ex.name, number: i+1, effort}];
  });
  const selected = completed.find(s => s.number === choice) ?? completed.at(-1);
  if (!selected) return null;
  return <div className="gym-ask-set">
    {completed.length === 1 ? <span>Set {selected.number} · {selected.effort}</span> :
      <select aria-label={"Set to discuss for " + ex.name} value={selected.number}
        onChange={e => choose(Number(e.target.value))}>
        {completed.map(s => <option key={s.number} value={s.number}>Set {s.number} · {s.effort}</option>)}
      </select>}
    <button type="button" disabled={unsaved} aria-label={"Ask Rowan about " + ex.name + " set " + selected.number}
      onClick={() => onAskSet(selected)}>Ask Rowan</button>
  </div>;
}

function previous(scope: string, day: string) {
  const prefix = namespace(scope);
  const history: History = new Map();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const date = key.slice(prefix.length, prefix.length + 10);
      if (date >= day) continue;
      const saved = read(key);
      if (!saved?.finished) continue;
      for (const ex of saved.lifts) {
        const name = historyKey(ex);
        if ((history.get(name)?.day ?? "") >= date || !ex.sets.some(s => s.done)) continue;
        history.set(name, { day: date, sets: ex.sets });
      }
    }
  } catch { /* No previous numbers if this browser disallows local storage. */ }
  return history;
}

function Rest({ end, setEnd }: { end: number; setEnd: (end: number) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end || now >= end) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 500);
    return () => window.clearTimeout(timer);
  }, [end, now]);
  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  function start(duration: number) {
    const t = Date.now();
    setNow(t);
    setEnd(t + duration * 1000);
  }
  return <div className="gym-timer">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="14" r="8"/><path d="M10 2h4M12 2v4m6 2 2-2m-8 4v4l2 2"/>
    </svg>
    {seconds > 0 ? <>
      <strong role="timer">Rest {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</strong>
      <button onClick={() => setEnd(end + 15_000)}>+15s</button>
      <button onClick={() => setEnd(0)}>Stop</button>
    </> : <>
      <strong role="status">{end ? "Rest complete" : "Rest timer"}</strong>
      <button aria-label="Rest 60 seconds" onClick={() => start(60)}>60s</button>
      <button aria-label="Rest 90 seconds" onClick={() => start(90)}>90s</button>
    </>}
  </div>;
}

// Remount on account, date or event change so edits never follow a different client.
export default function Workout(props: Props) {
  const storageKey = keyFor(props.scope, props.day, props.eventId);
  return <Log key={storageKey} {...props} storageKey={storageKey}/>;
}

function Log({ day, scope, storageKey, title, exercises, targets, eventId, onAsk, onAskSet, onBack }: Props & {storageKey: string}) {
  const [session, setSession] = useState<Session>(() => read(storageKey) ?? {
    lifts: exercises.map((n, i) => lift(n.trim(), "planned-" + i, targets?.[i])).filter(ex => ex.name),
    finished: false, restEnds: 0,
  });
  const current = useRef(session);
  const [unsaved, setUnsaved] = useState(false);
  const [name, setName] = useState("");
  const [undo, setUndo] = useState<{ original: Lift; index: number; removed: boolean }>();
  const [error, setError] = useState("");
  const [invalidSet, setInvalidSet] = useState("");
  const history = useMemo(() => previous(scope, day), [scope, day]);
  const { lifts, finished } = session;
  const all = lifts.flatMap(ex => ex.sets);
  const logged = all.filter(s => s.done);
  const counted = lifts.filter(ex => !timed(ex)).flatMap(ex => ex.sets.filter(s => s.done));
  const reps = counted.reduce((sum, s) => sum + Number(s.reps), 0);
  const seconds = lifts.filter(timed).flatMap(ex => ex.sets.filter(s => s.done)).reduce((sum, s) => sum + Number(s.reps), 0);
  const volume = counted.reduce((sum, s) => sum + Number(s.lb) * Number(s.reps), 0);
  const heading = useRef<HTMLHeadingElement>(null);

  function save(update: Partial<Session>) {
    const next = { ...current.current, ...update };
    current.current = next;
    setSession(next);
    setError("");
    setInvalidSet("");
    setUndo(undefined);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setUnsaved(false);
    } catch { setUnsaved(true); }
  }
  function change(id: string, update: Partial<Lift>) {
    save({ lifts: current.current.lifts.map(ex => ex.id === id ? { ...ex, ...update } : ex) });
  }
  function updateSet(ex: Lift, index: number, update: Partial<Row>) {
    change(ex.id, { sets: ex.sets.map((s, i) => i === index ? { ...s, ...update } : s) });
  }
  function finish() {
    if (!logged.length) return setError("Check off at least one set before finishing.");
    if (all.some(s => !s.done && (s.lb || s.reps))) {
      return setError("Check off the sets you entered, or clear their numbers to skip them.");
    }
    save({ finished: true, restEnds: 0 });
    heading.current?.focus();
  }
  function addExercise() {
    if (!name.trim()) return;
    save({ lifts: [...lifts, lift(name.trim(), "added-" + crypto.randomUUID())] });
    setName("");
  }

  return <section className="gym-log">
    <div className="gym-tools">
      <button className="gym-back" onClick={onBack}>‹ Calendar</button>
      <span>{format(day)}</span>
    </div>
    <header className="gym-title">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p>{finished ? "Workout complete" : logged.length + " of " + all.length + " sets complete"}</p>
      <progress aria-label="Completed sets" max={all.length || 1} value={logged.length}/>
      {finished ? <div className="gym-total">
        <span><b>{logged.length}</b> sets</span>
        {!!reps && <span><b>{reps}</b> reps</span>}
        {!!seconds && <span><b>{seconds}</b> seconds</span>}
        {!!volume && <span><b>{volume.toLocaleString("en-US")}</b> lb lifted</span>}
      </div> : <Rest end={session.restEnds} setEnd={restEnds => save({ restEnds })}/>}
    </header>
    {unsaved && <div className="gym-warning" role="alert">Storage is unavailable. Your changes may be lost if you leave.
      <button onClick={() => save({})}>Retry save</button>
    </div>}
    {finished ? <div className="gym-tools">
      <button className="gym-solid" onClick={onBack}>Back to calendar</button>
      <button onClick={() => save({ finished: false })}>Edit workout</button>
    </div> : !!lifts.length && <p className="gym-hint">Enter 0 lb for bodyweight. Tap ✓ after each set.</p>}
    {lifts.map((ex, index) => {
      const last = history.get(historyKey(ex));
      const unit = timed(ex) ? "seconds" : "reps";
      return <article className="gym-lift" key={ex.id} aria-label={ex.name}>
        <div className="gym-name">
          <span>{String(index + 1).padStart(2, "0")}</span>
          <h2 data-lift-key={ex.id} tabIndex={-1}>{ex.name}</h2>
        </div>
        {ex.target && <p className="gym-goal"><strong>Goal</strong> · {ex.target.sets} × {ex.target.reps}{ex.target.load && " · " + ex.target.load}</p>}
        {ex.target?.cue && <p className="gym-hint">{ex.target.cue}</p>}
        {last && <p className="gym-hint">Previous workout · {format(last.day)}</p>}
        <div className="gym-sets">
          <div className="gym-row gym-head" aria-hidden="true">
            <span>Set</span><span>Previous</span><span>lb</span><span>{timed(ex) ? "Sec" : "Reps"}</span><span>Done</span>
          </div>
          {ex.sets.map((s, i) => {
            if (finished && !s.done) return null;
            const prev = last?.sets[i];
            const label = ex.name + " set " + (i + 1);
            const activeError = invalidSet === ex.id + "-" + i;
            return <div key={i}>
              <div className={"gym-row" + (s.done ? " gym-checked" : "")}>
                <b>{i + 1}</b>
                {prev?.done && !finished && !s.done ?
                  <button className="gym-copy" aria-label={"Use previous " + asText(prev) + " for " + label}
                    onClick={() => updateSet(ex, i, { lb: prev.lb, reps: prev.reps })}>{asText(prev)}</button>
                  : <span>{prev?.done ? asText(prev) : "—"}</span>}
                {finished ? <><b>{s.lb}</b><b>{s.reps}</b><span aria-label="Complete">✓</span></> : <>
                  <input inputMode="decimal" type="text" maxLength={8} aria-label={label + " lb"} placeholder="–"
                    aria-invalid={activeError} value={s.lb} onFocus={e => e.target.select()}
                    onChange={e => updateSet(ex, i, { lb: e.target.value.replace(",", "."), done: false })}/>
                  <input inputMode="numeric" type="text" maxLength={5} aria-label={label + " " + unit} placeholder="–"
                    aria-invalid={activeError} value={s.reps} onFocus={e => e.target.select()}
                    onChange={e => updateSet(ex, i, { reps: e.target.value, done: false })}/>
                  <button className="gym-check" aria-label={"Complete " + label} aria-pressed={s.done} onClick={() => {
                    if (!s.done && !valid(s)) return setInvalidSet(ex.id + "-" + i);
                    updateSet(ex, i, { done: !s.done });
                  }}>✓</button>
                </>}
              </div>
              {activeError && <p role="alert" className="gym-warning">Enter a weight of 0 lb or more and a whole number of {unit} above 0.</p>}
            </div>;
          })}
          {finished && !ex.sets.some(s => s.done) && <p className="gym-hint">No sets logged</p>}
        </div>
        {!finished && <div className="gym-tools">
          <button className="gym-more" onClick={() => change(ex.id, { sets: [...ex.sets, row()] })}>+ Add set</button>
          {ex.sets.length > 1 && <button onClick={() => {
            change(ex.id, { sets: ex.sets.slice(0, -1) });
            setUndo({ original: ex, index, removed: false });
          }}>Remove last set</button>}
        </div>}
        {undo?.original.id === ex.id && !undo.removed && <button className="gym-undo" onClick={() => change(ex.id, { sets: undo.original.sets })}>Undo removed set</button>}
        <Capture value={ex.media} onChange={media => change(ex.id, { media })} accept="both" label={ex.name + " form"}/>
        {onAskSet && <AskSet ex={ex} eventId={eventId} onAskSet={onAskSet} unsaved={unsaved}/>}
        <details className="gym-extras" open={ex.note ? true : undefined}>
          <summary>{finished ? "Notes & questions" : "Notes & options"}</summary>
          {finished ? <p>{ex.note}</p> :
            <textarea aria-label={ex.name + " notes"} rows={2} placeholder="How did that feel?"
              value={ex.note} onChange={e => change(ex.id, { note: e.target.value })}/>}
          <div className="gym-tools">
            <button onClick={() => onAsk("Can we review my " + ex.name + " from " + format(day) + "?")}>Ask Rowan</button>
            {!finished && !ex.media.length && <button onClick={() => {
              save({ lifts: lifts.filter(item => item.id !== ex.id) });
              setUndo({ original: ex, index, removed: true });
            }}>Remove exercise</button>}
          </div>
        </details>
      </article>;
    })}
    {undo?.removed && <button className="gym-undo" onClick={() => {
      const restored = [...lifts];
      restored.splice(undo.index, 0, undo.original);
      save({ lifts: restored });
    }}>Restore {undo.original.name}</button>}
    {!finished && <>
      <form className="gym-add" onSubmit={e => { e.preventDefault(); addExercise(); }}>
        <input aria-label="Exercise name" value={name} maxLength={90} placeholder="Exercise name" onChange={e => setName(e.target.value)}/>
        <button disabled={!name.trim()}>+ Add exercise</button>
      </form>
      {error && <p className="gym-warning" role="alert">{error}</p>}
      <button className="gym-solid" onClick={finish}>Finish workout</button>
    </>}
  </section>;
}
