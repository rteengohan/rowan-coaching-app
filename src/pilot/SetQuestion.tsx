import { useState } from "react";
import { MediaPreview } from "./Capture";
import { clipsForSet } from "./Workout";
import { fmt, type SetNote } from "./planner";

export function SetQuestion({scope, note, save, back, discard}: {
  scope: string;
  note: SetNote;
  save: (next: SetNote) => boolean;
  back: () => void;
  discard: () => void;
}) {
  const [local, setLocal] = useState(note);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const {set, day} = local;
  const clips = clipsForSet(scope, day, set);
  const current = set.clip && clips.includes(set.clip) ? set.clip : "";
  function edit(next: SetNote) {
    setLocal(next);
    setFailed(!save(next));
    setConfirm(false);
  }
  return <section className="jk-card jk-detail jk-set-question">
    <button className="jk-text" disabled={failed} onClick={back}>‹ Back to workout</button>
    <h1>Ask Rowan</h1>
    <div className="jk-set-context">
      <small>{fmt(day)} · Set {set.number}</small>
      <h2>{set.exercise}</h2>
      <strong>{set.effort}</strong>
    </div>
    <form onSubmit={e => {
      e.preventDefault();
      if (!local.body.trim()) return;
      if (!save({...local, body:local.body.trim(), draft:false, set:{...set, clip:current || undefined}})) setFailed(true);
    }}>
      <label>Your question<textarea value={local.body} maxLength={2000}
        onChange={e=>edit({...local,body:e.target.value})}/></label>
      {clips.length>0 && <label>Clip to review on this device
        <select value={current} onChange={e => edit({...local, set:{...set,clip:e.target.value || undefined}})}>
          <option value="">No clip</option>
          {clips.map((ref, i)=><option key={ref} value={ref}>Clip {i+1}</option>)}
        </select>
      </label>}
      {current && <MediaPreview key={current} mediaRef={current}/>}
      {set.clip && !current && <p role="status">The original clip is unavailable. You can still save your question.</p>}
      {clips.length>0 && <p className="jk-set-help">Choose the clip that matches this set. It stays in this browser for you to review on your call.</p>}
      {failed ? <div role="alert">Your latest edit hasn’t been saved. Keep this page open.
        <button type="button" className="jk-text" onClick={()=>edit(local)}>Retry saving draft</button>
      </div> : <small>Private draft saved in this browser. Rowan hasn’t received it.</small>}
      <button type="submit" className="jk-primary" disabled={!local.body.trim()}>Save for my call</button>
    </form>
    {confirm ? <div className="jk-set-actions"><span>Discard this draft? Your workout and clip will stay.</span>
      <button className="jk-text" onClick={discard}>Discard question</button>
      <button className="jk-text" onClick={()=>setConfirm(false)}>Keep writing</button>
    </div> : <button className="jk-text" onClick={()=>setConfirm(true)}>Discard draft</button>}
  </section>;
}

export function SavedSetClip({scope, note}: {scope:string; note:SetNote}) {
  const [show, setShow] = useState(false);
  const {clip} = note.set;
  if (!clip) return null;
  return clipsForSet(scope, note.day, note.set).includes(clip)
    ? <details onToggle={e=>setShow(e.currentTarget.open)}><summary>Review clip on this device</summary>{show && <MediaPreview mediaRef={clip}/>}</details>
    : <small>Clip unavailable. Your question is saved.</small>;
}
