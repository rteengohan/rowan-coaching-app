import { useState, type FormEvent } from "react";
import { newId } from "../app/demo-helpers.tsx";
import type { Routine } from "../domain/types.ts";
import { assigned, clock, dateKey, dateOf, fmt, names, type Kind, type Slot, safeLink } from "./planner";
import "./editor.css";

type Props = {
  day: string;
  slot?: Slot;
  slots: Slot[];
  routines: Routine[];
  onSave: (slot: Slot) => void;
  onCancel: () => void;
  onDelete: (slot: Slot) => void;
};
type Plan = Pick<Slot, "exercises" | "title" | "targets">;
const defaults: Record<Kind,string> = { workout: "Workout", solo: "Check-in with Rowan", group: "Group check-in" };
const split = (lines: string) => lines.split(/\r?\n/).map(line => line.trim()).filter(Boolean);

function reusable(slots: Slot[], current?: Slot) {
  const seen = new Set<string>();
  return slots.filter(s => s.id !== current?.id && s.kind === "workout" && s.exercises.length)
    .sort((a, b) => b.day.localeCompare(a.day) || b.time.localeCompare(a.time))
    .filter(s => {
      const signature = JSON.stringify([s.title,s.exercises,s.targets]);
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
}

export default function Editor(props: Props) {
  return <EventForm key={props.slot?.id ?? props.day} {...props} />;
}

function EventForm({day, slot, slots, routines, onSave, onCancel, onDelete}: Props) {
  const [kind,setKind] = useState<Kind>(slot?.kind ?? "workout");
  const [when,setWhen] = useState(slot?.day ?? day);
  const [time,setTime] = useState(slot?.time ?? "17:30");
  const [titles,setTitles] = useState<Record<Kind,string>>(() => ({ workout: "", solo: "", group: "", ...(slot && { [slot.kind]: slot.title }) }));
  const [source,setSource] = useState(slot?.kind === "workout" && slot.targets?.length ? "original" : "");
  const [lines,setLines] = useState(slot?.exercises.join("\n") ?? "");
  const [link,setLink] = useState(slot?.link ?? "");
  const [confirm,setConfirm] = useState(false);
  const [error,setError] = useState("");
  const workouts = reusable(slots,slot);
  const options = new Map<string,Plan>();
  if (slot?.kind === "workout") options.set("original",slot);
  for (const r of routines) options.set("coach/"+r.id,assigned(r));
  for (const w of workouts) options.set("reuse/"+w.id,w);
  const plan = options.get(source);
  const title = titles[kind];
  const setTitle = (text:string) => setTitles(prev => ({...prev,[kind]:text}));
  const conflict = slots.find(s => s.id !== slot?.id && s.day === when && s.time === time);

  function submit(e:FormEvent) {
    e.preventDefault();
    if (!when || !/^\d{4}-\d{2}-\d{2}$/.test(when) || dateKey(dateOf(when)) !== when || !time) {
      setError("Choose a date and time to continue.");
      return;
    }
    const joinLink = kind === "workout" || !link.trim() ? null : safeLink(link);
    if (kind !== "workout" && link.trim() && !joinLink) {
      setError("Paste the full meeting link, starting with https://");
      return;
    }
    const exercises = kind === "workout" ? plan?.exercises ?? split(lines) : [];
    const targets = kind === "workout" ? plan?.targets : undefined;
    onSave({
      id:slot?.id ?? newId(), day:when, time, kind, title:title.trim() || defaults[kind],
      exercises:[...exercises], ...(targets?.length ? { targets: targets.map(t => ({...t})) } : {}),
      ...(joinLink ? { link: joinLink } : {}),
    });
  }

  if (confirm && slot) return <section className="je" aria-labelledby="je-delete">
    <div className="je-panel">
      <h1 id="je-delete">Remove this event?</h1>
      <p>{slot.title} · {fmt(slot.day)} at {clock(slot.time)}</p>
      <p>This removes only this calendar entry from your device.</p>
      <div className="je-actions">
        <button type="button" onClick={() => setConfirm(false)}>Keep event</button>
        <button type="button" className="je-remove" onClick={() => onDelete(slot)}>Confirm removal</button>
      </div>
    </div>
  </section>;

  return <section className="je" aria-labelledby="je-title">
    <button type="button" className="je-back" onClick={onCancel}>← Calendar</button>
    <form className="je-panel" onSubmit={submit}>
      <h1 id="je-title">{slot ? "Edit event" : "Add to calendar"}</h1>
      <div className="je-kinds" role="group" aria-label="Event type">
        {(Object.keys(names) as Kind[]).map(k =>
          <button type="button" key={k} aria-pressed={kind===k} onClick={() => setKind(k)}>{names[k]}</button>
        )}
      </div>
      <div className="je-when">
        <label>Date<input type="date" required value={when} onChange={e => setWhen(e.target.value)} /></label>
        <label>Time<input type="time" required value={time} onChange={e => setTime(e.target.value)} /></label>
      </div>
      {conflict && <p role="status">You already have “{conflict.title}” at {clock(time)}. You can still save both.</p>}
      {kind !== "workout" && <label>Meeting link (optional)<input type="url" inputMode="url" placeholder="https://meet.google.com/… or https://zoom.us/j/…"
        maxLength={500} value={link} onChange={e => setLink(e.target.value)} /></label>}
      {kind === "workout" && options.size > 0 && <label>Routine
        <select value={source} onChange={e => {
          const picked = options.get(e.target.value);
          setSource(e.target.value);
          if (picked) setTitle(picked.title);
          else if (title === plan?.title) setTitle("");
        }}>
          <option value="">My own exercises</option>
          {slot?.kind==="workout" && <option value="original">Current plan · {slot.title}</option>}
          {routines.length>0 && <optgroup label="From Rowan">
            {routines.map(r => <option value={"coach/"+r.id} key={r.id}>{r.title}</option>)}
          </optgroup>}
          {workouts.length>0 && <optgroup label="Reuse a workout">
            {workouts.map(s => <option value={"reuse/"+s.id} key={s.id}>{s.title} · {fmt(s.day)}</option>)}
          </optgroup>}
        </select>
      </label>}
      <label>Title<input value={title} placeholder={defaults[kind]} onChange={e => setTitle(e.target.value)} /></label>
      {kind === "workout" ? plan ? <div className="je-preview">
        <strong>Exercises</strong>
        <ol>{plan.exercises.map((name,i) => {
          const t=plan.targets?.[i];
          return <li key={i}>{name}{t && <span> · {t.sets} × {t.reps}{t.load && " · "+t.load}</span>}</li>;
        })}</ol>
        <button type="button" onClick={() => { setLines(plan.exercises.join("\n")); setSource(""); }}>Use just the exercise names</button>
      </div> : <div>
        <label>Exercises<textarea rows={3} value={lines} placeholder={"Goblet squat\nDumbbell row"} onChange={e => setLines(e.target.value)} /></label>
        <p>One exercise per line. You can also add them at the gym.</p>
      </div> : <p>This reminder stays on this device. It won’t invite anyone or start a video call.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="je-actions">
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="submit" className="je-save">{slot ? "Save changes" : "Save event"}</button>
      </div>
      {slot && <button type="button" className="je-delete" onClick={() => setConfirm(true)}>Remove event</button>}
    </form>
  </section>;
}
