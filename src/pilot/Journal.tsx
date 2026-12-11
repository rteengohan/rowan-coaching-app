import { useEffect, useRef, useState } from "react";
import Capture, { deleteCapture, MediaPreview } from "./Capture";
import "./journal.css";

type Props = {
  scope: string;
  day: string;
  mode: "meals" | "progress";
  onBack: () => void;
  onAsk: (question: string) => void;
  /** Meal question flow (optional, so the progress view and legacy callers keep working). */
  focus?: string;
  saved?: Set<string>;
  onSaveMeal?: (m: { mealId: string; label: string; body: string }) => boolean;
  onWithdrawMeal?: (mealId: string) => boolean;
  onOpenCall?: () => void;
};
export const KINDS = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack", tracker: "Tracker screenshot" } as const;
type Kind = keyof typeof KINDS;
/** A private "What would Rowan do?" note on one meal. Stays in this browser. */
type MealQuestion = { body: string; context: boolean; chose: string; updated: string };
type Meal = { id: string; name: string; calories: string; notes: string; media: string[]; kind?: Kind; time?: string; question?: MealQuestion };
type Entry = { meals: Meal[]; target: string; weight: string; scale: string[]; photos: string[] };
type History = { day: string; entry: Entry };

function fresh(): Entry {
  return { meals: [], target: "", weight: "", scale: [], photos: [] };
}
function prefix(scope: string) {
  return "jk:journal:v1:" + encodeURIComponent(scope) + ":";
}
function refs(items: unknown) {
  return Array.isArray(items) && items.every(item => typeof item === "string");
}
function read(scope: string, day: string): Entry {
  const raw = localStorage.getItem(prefix(scope) + day);
  if (raw === null) return fresh();
  const value: Entry = JSON.parse(raw);
  if (!Array.isArray(value.meals) || !value.meals.every(m =>
    [m.id, m.name, m.calories, m.notes].every(field => typeof field === "string") && refs(m.media)
    && (m.kind === undefined || (typeof m.kind === "string" && Object.hasOwn(KINDS, m.kind))) && (m.time === undefined || /^\d{2}:\d{2}$/.test(m.time))
    && (m.question === undefined || (typeof m.question.body === "string" && typeof m.question.chose === "string"
      && typeof m.question.context === "boolean" && typeof m.question.updated === "string")))
    || typeof value.target !== "string" || typeof value.weight !== "string"
    || !refs(value.photos) || !refs(value.scale)) throw new Error("Unreadable entry");
  return value;
}
function load(scope: string, day: string) {
  try { return { entry: read(scope, day), blocked: false }; }
  catch { return { entry: fresh(), blocked: true }; }
}
function history(scope: string, day: string): { past: History[]; incomplete: boolean } {
  const past: History[] = [];
  let incomplete = false;
  try {
    const start = prefix(scope);
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(start)) continue;
      const date = key.slice(start.length);
      if (date === day || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      try {
        const entry = read(scope, date);
        if (hasProgress(entry)) past.push({ day: date, entry });
      } catch { incomplete = true; }
    }
  } catch { incomplete = true; }
  return { past, incomplete };
}
function amount(s: string, positive = false): number | null {
  // US formatting. A pasted "2,000" is a target of two thousand, never two.
  if (!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)$/.test(s.trim())) return null;
  const number = Number(s.trim().replaceAll(",", ""));
  return Number.isFinite(number) && (!positive || number > 0) ? number : null;
}
function hasProgress(entry: Entry) {
  return amount(entry.weight, true) !== null || entry.photos.length > 0 || entry.scale.length > 0;
}
function hasMeal(meal: Meal) {
  return Boolean(meal.name.trim() || meal.calories.trim() || meal.notes.trim() || meal.media.length);
}
function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}
function guessKind(time: string): Kind {
  return time < "10:30" ? "breakfast" : time < "15:00" ? "lunch" : time >= "17:00" && time < "21:00" ? "dinner" : "snack";
}
function clock12(time: string) {
  const h = Number(time.slice(0, 2));
  return (h % 12 || 12) + time.slice(2) + (h < 12 ? " AM" : " PM");
}
/** Tracker screenshots show another app's numbers: never added to totals here (no double counting). */
const counts = (m: Meal) => m.kind !== "tracker";
export function mealLabel(m: Pick<Meal, "kind" | "name" | "time">) {
  const kind = m.kind ? KINDS[m.kind] : "Meal";
  return (m.name.trim() && m.name.trim() !== kind ? kind + ": " + m.name.trim() : kind) + (m.time ? " · " + clock12(m.time) : "");
}
function fmt(n: number) {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
function displayDay(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
export function journalSummary(scope: string, day: string) {
  const { entry } = load(scope, day);
  return {
    meals: entry.meals.filter(hasMeal).length,
    weight: amount(entry.weight, true) === null ? "" : entry.weight,
    photos: entry.photos.length + entry.scale.length,
  };
}

type Change = (update: (previous: Entry) => Entry) => boolean;

export default function Journal(props: Props) {
  // Remount even if the calendar swaps clients or dates without leaving the journal.
  return <JournalDay key={prefix(props.scope) + props.day + props.mode} {...props} />;
}

function JournalDay({ scope, day, mode, onBack, onAsk, focus, saved, onSaveMeal, onWithdrawMeal, onOpenCall }: Props) {
  const [{ entry: initial, blocked }] = useState(() => load(scope, day));
  const [entry, setEntry] = useState(initial);
  const latest = useRef(initial);
  const [unsaved, setUnsaved] = useState(false);
  const meals = mode === "meals";
  const change: Change = update => {
    if (blocked) return false;
    // A camera callback can arrive after another field has changed.
    const next = update(latest.current);
    latest.current = next;
    setEntry(next);
    try {
      localStorage.setItem(prefix(scope) + day, JSON.stringify(next));
      setUnsaved(false);
      return true;
    } catch {
      setUnsaved(true);
      return false;
    }
  };
  return (
    <section className="jr" aria-label={meals ? "Meal journal" : "Progress journal"}>
      <header className="jr-head">
        <button className="jr-link" onClick={onBack}>← Calendar</button>
        <time dateTime={day}>{displayDay(day)}</time>
      </header>
      <div>
        <h1>{meals ? "Meals" : "Progress"}</h1>
        <p className="jr-hint">{meals ? "Meals stay on this device only. Use your own phone or computer." : "This journal uses local browser storage. Use a personal device."}</p>
      </div>
      {blocked ? <p className="jr-alert" role="alert">This browser couldn’t open your journal. Check storage permissions and try again. Your saved entries haven’t been changed.</p> : <>
        {unsaved && <div className="jr-alert" role="alert">Changes haven’t been saved. Free up browser storage before leaving.
          <button className="jr-link" onClick={() => change(prev => prev)}>Try again</button></div>}
        {meals
          ? <Meals entry={entry} change={change} day={day} onAsk={onAsk} scope={scope} focus={focus} saved={saved}
            onSaveMeal={onSaveMeal} onWithdrawMeal={onWithdrawMeal} onOpenCall={onOpenCall} />
          : <Progress entry={entry} change={change} day={day} scope={scope} onAsk={onAsk} />}
      </>}
    </section>
  );
}

function Portion({ apply }: { apply: (calories: string) => void }) {
  const [per, setPer] = useState("");
  const [count, setCount] = useState("");
  const kcal = amount(per);
  const servings = amount(count, true);
  const result = kcal === null || servings === null ? null : kcal * servings;
  return (
    <details className="jr-calc">
      <summary>Calculate from a serving size</summary>
      <div className="jr-pair">
        <label>Calories per serving<input inputMode="decimal" value={per} maxLength={8} onChange={e => setPer(e.target.value)} /></label>
        <label>Servings eaten<input inputMode="decimal" value={count} maxLength={8} placeholder="e.g. 1.5" onChange={e => setCount(e.target.value)} /></label>
      </div>
      {result !== null ? <button className="jr-alt" onClick={() => apply(String(Math.round(result * 100) / 100))}>
        Use {fmt(result)} calories
      </button> : <p className="jr-hint">Enter calories from the label and how many servings you ate.</p>}
    </details>
  );
}

type Panel = Pick<Props, "day" | "onAsk"> & { entry: Entry; change: Change };
type MealPanel = Panel & Pick<Props, "focus" | "saved" | "onSaveMeal" | "onWithdrawMeal" | "onOpenCall"> & { scope: string };

/** Private "What would Rowan do?" for one saved meal: question, optional numbers, and later "What I chose". */
function MealAsk({ meal, numbers, saved, save, onSaveMeal, onWithdrawMeal, onOpenCall, startOpen }: {
  meal: Meal; numbers: string; saved: boolean; save: (q: MealQuestion | undefined) => boolean; startOpen: boolean;
} & Pick<Props, "onSaveMeal" | "onWithdrawMeal" | "onOpenCall">) {
  const q = meal.question;
  const [open, setOpen] = useState(startOpen && !q);
  const [body, setBody] = useState(q?.body ?? "");
  const [context, setContext] = useState(q?.context ?? false);
  const [chose, setChose] = useState(q?.chose ?? "");
  const [status, setStatus] = useState("");
  const label = mealLabel(meal);
  const full = (question: MealQuestion) =>
    [label + ".", question.body, question.context && numbers ? numbers : "", question.chose ? "What I chose: " + question.chose : ""].filter(Boolean).join(" ");
  function store() {
    if (!body.trim()) return;
    const next = { body: body.trim(), context, chose: chose.trim(), updated: new Date().toISOString() };
    if (!save(next)) { setStatus("Couldn’t save to this browser. Your words are still here."); return; }
    // Keep a call copy in step with the edited question.
    if (saved && onSaveMeal) onSaveMeal({ mealId: meal.id, label, body: full(next) });
    setStatus("Saved on this device only.");
    setOpen(false);
  }
  if (!open && !q) return <button className="jr-link" aria-label={"What would Rowan do? " + label} onClick={() => setOpen(true)}>What would Rowan do?</button>;
  if (!open && q) return <div className="jr-ask" data-meal-question={meal.id}>
    <p><strong>Your question:</strong> {q.body}</p>
    {q.context && numbers && <p className="jr-hint">{numbers}</p>}
    <p><strong>What I chose:</strong> {q.chose || <span className="jr-hint">Not recorded yet</span>}</p>
    <p className="jr-hint">{saved ? "On your call list for your next private 1-on-1, never shown in group sessions. Still only on this device. Rowan hasn’t received it." : "Private draft on this device. Rowan hasn’t received this."}</p>
    <div className="jr-actions">
      <button className="jr-link" onClick={() => setOpen(true)}>{q.chose ? "Edit" : "Add what I chose"}</button>
      {onSaveMeal && !saved && <button className="jr-alt" onClick={() => { if (onSaveMeal({ mealId: meal.id, label, body: full(q) })) setStatus("Saved for your next private 1-on-1."); }}>Save for my next 1-on-1</button>}
      {saved && onOpenCall && <button className="jr-link" onClick={onOpenCall}>See my call list</button>}
      {saved && onWithdrawMeal && <button className="jr-link" onClick={() => { if (onWithdrawMeal(meal.id)) setStatus("Removed from your call list. The question stays here."); }}>Remove from call</button>}
      {!saved && <button className="jr-link" onClick={() => { if (save(undefined)) { setBody(""); setChose(""); setContext(false); setStatus("Question deleted."); } }}>Delete question</button>}
    </div>
    {status && <p role="status" className="jr-hint">{status}</p>}
  </div>;
  return <form className="jr-ask" onSubmit={e => { e.preventDefault(); store(); }}>
    <label>What would Rowan do?<textarea rows={2} maxLength={1000} value={body} placeholder="e.g. 300 calories left tonight. What could I choose?" onChange={e => setBody(e.target.value)} /></label>
    {numbers && <label className="jr-check"><input type="checkbox" checked={context} onChange={e => setContext(e.target.checked)} /> Include today’s numbers: {numbers}</label>}
    <label>What I chose (you can add this later)<input maxLength={300} value={chose} onChange={e => setChose(e.target.value)} /></label>
    <div className="jr-actions">
      <button className="jr-primary" disabled={!body.trim()}>Save question</button>
      <button type="button" className="jr-link" onClick={() => { setBody(q?.body ?? ""); setChose(q?.chose ?? ""); setContext(q?.context ?? false); setOpen(false); }}>Cancel</button>
    </div>
    <p className="jr-hint">Stays private on this device until you choose to save it for your call. Nothing is sent to Rowan from here.</p>
    {status && <p role="status" className="jr-hint">{status}</p>}
  </form>;
}

function Meals({ entry, change, day, onAsk, scope, focus, saved, onSaveMeal, onWithdrawMeal, onOpenCall }: MealPanel) {
  const [editing, edit] = useState<string | null>(() => entry.meals.length ? null : crypto.randomUUID());
  // Category and time are chosen before anything is saved; nothing is stored until the meal has content.
  const [pending, setPending] = useState<{ kind: Kind; time: string }>(() => { const t = nowTime(); return { kind: guessKind(t), time: t }; });
  const [remove, confirmRemove] = useState(false);
  const [cleanupError, setCleanupError] = useState(false);
  const meal = entry.meals.find(m => m.id === editing);
  const draft: Meal = meal ?? { id: editing ?? "", name: "", calories: "", notes: "", media: [], kind: pending.kind, time: pending.time };
  // "Back to meal" from the call list lands on the exact item.
  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById("meal-" + focus);
    el?.scrollIntoView?.({ block: "center" });
    el?.focus({ preventScroll: true });
  }, [focus]);
  const other = entry.meals.filter(m => m.id !== editing && hasMeal(m))
    .sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));
  const [withdrawError, setWithdrawError] = useState(false);
  function withdraw(id: string) {
    if (saved?.has(id) && onWithdrawMeal && !onWithdrawMeal(id)) setWithdrawError(true);
  }
  function update(fields: Partial<Meal>) {
    let emptied = false;
    change(prev => {
      const all = prev.meals.slice();
      const i = all.findIndex(m => m.id === draft.id);
      const next = { ...(all[i] ?? draft), ...fields };
      emptied = i >= 0 && !hasMeal(next);
      if (i >= 0) all.splice(i, 1, ...(hasMeal(next) ? [next] : []));
      else if (hasMeal(next)) all.push(next);
      return { ...prev, meals: all };
    });
    // Clearing every field removes the meal, so its call-list copy goes too.
    if (emptied) withdraw(draft.id);
  }
  function setMeta(fields: { kind?: Kind; time?: string }) {
    if (meal) update(fields);
    else setPending(p => ({ ...p, ...fields }));
  }
  function open(id: string | null) {
    confirmRemove(false);
    if (id && !entry.meals.some(m => m.id === id)) { const t = nowTime(); setPending({ kind: guessKind(t), time: t }); }
    edit(id);
  }
  async function erase() {
    if (!meal) return;
    const ok = change(prev => ({ ...prev, meals: prev.meals.filter(m => m.id !== meal.id) }));
    if (!ok) {
      change(prev => ({ ...prev, meals: [...prev.meals, meal] }));
      return;
    }
    withdraw(meal.id);
    open(null);
    const results = await Promise.allSettled(meal.media.map(async ref => {
      if (!ref.startsWith("jkr/v1/" + encodeURIComponent(scope) + "/")) throw new Error("Unknown media owner");
      await deleteCapture(ref);
    }));
    setCleanupError(results.some(result => result.status === "rejected"));
  }
  const counted = entry.meals.filter(counts);
  const estimated = counted.map(m => amount(m.calories)).filter(n => n !== null);
  const missing = counted.length - estimated.length;
  const total = estimated.reduce((a, b) => a + b, 0);
  const target = amount(entry.target, true);
  const left = target === null || missing ? null : Math.round((target - total) * 100) / 100;
  const invalidCalories = Boolean(draft.calories && amount(draft.calories) === null);
  const tracker = draft.kind === "tracker";
  const numbers = [
    estimated.length ? "Logged " + fmt(total) + " calories" + (missing ? " (plus " + missing + " without a count)" : "") : "",
    target === null ? "" : "of my " + fmt(target) + " target",
    left === null ? "" : (left < 0 ? fmt(Math.abs(left)) + " above" : fmt(left) + " left"),
  ].filter(Boolean).join(", ");
  const context = [
    "Can we talk through my meals for " + displayDay(day) + "?",
    target === null ? "" : "My target is " + fmt(target) + " calories.",
    estimated.length ? "I logged " + fmt(total) + " calories." : "",
    missing ? "Some meals have no calorie count." : "",
    "What would you do for the rest of the day?",
  ].filter(Boolean).join(" ");
  function saveQuestion(m: Meal, q: MealQuestion | undefined) {
    return change(prev => ({ ...prev, meals: prev.meals.map(x => x.id === m.id ? (q ? { ...x, question: q } : (({ question: _q, ...rest }) => rest)(x)) : x) }));
  }
  return <>
    {editing ? <section key={editing} className="jr-card jr-edit">
      <h2>{meal ? "Meal details" : "Add a meal"}</h2>
      <Capture label={tracker ? "Tracker screenshot" : "Meal photo or video"} accept={tracker ? "photo" : "both"} value={draft.media} onChange={media => update({ media })} />
      <p className="jr-hint">{tracker ? "Add a screenshot from your tracking app. Its numbers aren’t added to the totals here, so nothing is counted twice." : "Take a photo, or talk through your meal on video. Everything else is optional."}</p>
      <fieldset className="jr-kinds"><legend>Type</legend>
        {(Object.keys(KINDS) as Kind[]).map(k => <label key={k} className={draft.kind === k ? "jr-kind is-on" : "jr-kind"}>
          <input type="radio" name={"kind-" + draft.id} checked={draft.kind === k} onChange={() => setMeta({ kind: k })} />{KINDS[k]}</label>)}
      </fieldset>
      <div className="jr-pair jr-meal-fields">
        <label>Time<input type="time" value={draft.time ?? ""} onChange={e => e.target.value && setMeta({ time: e.target.value })} /></label>
        <label>Name<input value={draft.name} placeholder="Optional" maxLength={80} onChange={e => update({ name: e.target.value })} /></label>
      </div>
      {!tracker && <>
        <label>Calories<input value={draft.calories} inputMode="decimal" placeholder="Optional" maxLength={8} aria-invalid={invalidCalories} onChange={e => update({ calories: e.target.value })} /></label>
        {invalidCalories && <p role="alert" className="jr-hint">Enter a nonnegative number or leave calories blank.</p>}
        <Portion apply={calories => update({ calories })} />
      </>}
      <label>Notes<textarea rows={2} maxLength={1000} placeholder="Optional" value={draft.notes} onChange={e => update({ notes: e.target.value })} /></label>
      <div className="jr-actions">
        <button className="jr-primary" disabled={invalidCalories} onClick={() => open(null)}>{meal ? "Done" : "Close"}</button>
        {meal && !remove && <button className="jr-link" onClick={() => confirmRemove(true)}>Delete meal</button>}
      </div>
      {!meal && <p className="jr-hint">Nothing is saved until you add a photo, video, name, calories or a note.</p>}
      {meal && remove && <div className="jr-alert">Delete this meal, its question and its photos and videos from this browser?
        <div className="jr-actions"><button className="jr-alt" onClick={() => confirmRemove(false)}>Keep meal</button>
          <button className="jr-link" onClick={() => void erase()}>Yes, delete</button></div></div>}
    </section> : <button className="jr-primary jr-add" onClick={() => open(crypto.randomUUID())}>+ Add a meal or snack</button>}
    {cleanupError && <p role="alert" className="jr-alert">The meal was removed, but this browser couldn’t erase all of its media.</p>}
    {withdrawError && <p role="alert" className="jr-alert">The meal was removed, but its question is still on your call list. Remove it there.</p>}
    {other.length > 0 && <section className="jr-card" aria-label="Today's meals"><h2>{"Meals · " + displayDay(day)}</h2>
      {other.map(m => <article key={m.id} className={"jr-item" + (focus === m.id ? " is-focus" : "")} id={"meal-" + m.id} data-meal={m.id} tabIndex={-1}>
        {m.media[0] ? <div className="jr-thumb"><MediaPreview mediaRef={m.media[0]} /></div> : <div className="jr-thumb jr-thumb-empty" aria-hidden="true" />}
        <div><strong>{mealLabel(m)}</strong>
          <p className="jr-hint">{m.kind === "tracker" ? "Not added to totals" : amount(m.calories) === null ? "Calories unknown" : m.calories + " calories"}{m.media.length > 1 ? " · " + m.media.length + " attachments" : ""}</p>
          {m.notes && <p>{m.notes}</p>}
          <MealAsk meal={m} numbers={numbers} saved={Boolean(saved?.has(m.id))} save={q => saveQuestion(m, q)} startOpen={focus === m.id}
            onSaveMeal={onSaveMeal} onWithdrawMeal={onWithdrawMeal} onOpenCall={onOpenCall} /></div>
        <button className="jr-link" aria-label={"Edit " + mealLabel(m)} onClick={() => open(m.id)}>Edit</button>
      </article>)}
    </section>}
    <section className="jr-card jr-totals" aria-label="Daily calorie calculator">
      <details><summary>Calories (optional){estimated.length ? " · " + fmt(total) + " logged" : ""}</summary>
      <div className="jr-metrics">
        <div><span>Calories logged</span><strong>{estimated.length ? fmt(total) : "—"}</strong></div>
        <div><span>{left !== null && left < 0 ? "Above target" : "Remaining"}</span><strong>{left === null ? "—" : fmt(Math.abs(left))}</strong></div>
        <label>Daily target<input aria-label="Daily calorie target" inputMode="decimal" placeholder="Optional" maxLength={8} value={entry.target}
          onChange={e => change(prev => ({ ...prev, target: e.target.value }))} /></label>
      </div>
      {entry.target && target === null && <p className="jr-hint">Enter a target greater than zero.</p>}
      {missing > 0 && <p className="jr-hint">{missing} {missing === 1 ? "meal needs" : "meals need"} a calorie count to calculate what’s left.</p>}
      {entry.meals.some(m => m.kind === "tracker") && <p className="jr-hint">Tracker screenshots aren’t added here.</p>}
      </details>
    </section>
    <button className="jr-alt" onClick={() => onAsk(context)}>What would Rowan do? (whole day)</button>
  </>;
}

function PastEntry({ day, entry }: History) {
  // Avoid loading every previous photo into memory when the user opens Progress.
  const [open, setOpen] = useState(false);
  return <details className="jr-history" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{displayDay(day)}{amount(entry.weight, true) !== null && " · " + entry.weight + " lb"}
      {entry.photos.length > 0 && " · " + entry.photos.length + (entry.photos.length === 1 ? " photo" : " photos")}
      {entry.scale.length > 0 && " · Scale photo"}</summary>
    {open && <>
      <div className="jr-grid">{entry.photos.map(ref => <MediaPreview key={ref} mediaRef={ref} />)}</div>
      {entry.scale.length > 0 && <><h3>Scale</h3><div className="jr-grid">{entry.scale.map(ref => <MediaPreview key={ref} mediaRef={ref} />)}</div></>}
      {!entry.photos.length && !entry.scale.length && <p className="jr-hint">Weigh-in only</p>}
    </>}
  </details>;
}

function Progress({ entry, change, day, scope, onAsk }: Panel & { scope: string }) {
  const [{ past, incomplete }] = useState(() => history(scope, day));
  const all = [...past, ...(hasProgress(entry) ? [{ day, entry }] : [])].sort((a, b) => b.day.localeCompare(a.day));
  const photographed = all.filter(h => h.entry.photos.length > 0);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const before = photographed.find(h => h.day === first) ?? photographed.at(-1);
  const after = photographed.find(h => h.day === second && h.day !== before?.day) ?? photographed.find(h => h.day !== before?.day);
  const invalidWeight = Boolean(entry.weight && amount(entry.weight, true) === null);
  return <>
    <section className="jr-card">
      <h2>Progress photos</h2>
      <Capture value={entry.photos} accept="photo" label="Progress photos" onChange={photos => change(prev => ({ ...prev, photos }))} />
      {!entry.photos.length && <p className="jr-hint">Use the same angle and lighting each time for an easier comparison.</p>}
    </section>
    <section className="jr-card">
      <h2>Weigh-in</h2>
      <label>Weight (lb)<input inputMode="decimal" placeholder="Optional" maxLength={8} value={entry.weight} aria-invalid={invalidWeight}
        onChange={e => change(prev => ({ ...prev, weight: e.target.value }))} /></label>
      {invalidWeight && <p className="jr-hint" role="alert">Enter a weight above zero in pounds, or leave it blank.</p>}
      <h3>Scale photo</h3>
      <Capture value={entry.scale} accept="photo" label="Scale photo" onChange={scale => change(prev => ({ ...prev, scale }))} />
    </section>
    {incomplete && <p className="jr-alert" role="alert">Some older entries couldn’t be loaded from this browser.</p>}
    {before && after && <section className="jr-card">
      <h2>Compare photos</h2>
      <div className="jr-pair jr-compare">{[before, after].map(({ day: date, entry: data }, i) =>
        <div key={i}>
          <select aria-label={i ? "Second photo date" : "First photo date"} value={date} onChange={e => {
            if (i) setSecond(e.target.value);
            else { setFirst(e.target.value); if (after.day === e.target.value) setSecond(before.day); }
          }}>{photographed.map(h => <option key={h.day} disabled={i === 1 && h.day === before.day} value={h.day}>{displayDay(h.day)}</option>)}</select>
          {data.photos.map(ref => <MediaPreview key={ref} mediaRef={ref} />)}
          {amount(data.weight, true) !== null && <strong>{data.weight} lb</strong>}
        </div>)}</div>
    </section>}
    <section className="jr-card">
      <h2>Progress history</h2>
      {!all.length && <p className="jr-hint">Your weigh-ins and photos will appear here by date.</p>}
      {photographed.length === 1 && <p className="jr-hint">Add a photo on another day to compare them side by side.</p>}
      {all.map(h => <PastEntry key={h.day} {...h} />)}
    </section>
    <button className="jr-alt" onClick={() => onAsk("Can we review my progress since " + displayDay(day) + " at our next check-in?")}>Ask Rowan about my progress</button>
  </>;
}
