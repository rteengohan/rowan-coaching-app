import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.tsx";
import { useDemo } from "../demo/useDemo.ts";
import { DEMO_CLIENT_ID } from "../demo/seed.ts";
import { routinesFor } from "../domain/coaching.ts";
import type { Routine } from "../domain/types.ts";
import type { DemoStore } from "../demo/store-contract.ts";
import { MediaScope, clearCaptures } from "./Capture";
import Workout, {workoutStatus} from "./Workout";
import {SavedSetClip, SetQuestion} from "./SetQuestion";
import type {SetContext, SetNote} from "./planner";
import Journal, {journalSummary} from "./Journal";
import Editor from "./Editor";
import {dateKey,dateOf,shift,shiftMonth,dates,names,clock,fmt,readPlan,plannerKey,assigned,type Slot,type Planner,type Kind,type Note} from "./planner";
import { pictures } from "./pictures";
import "./pilot.css";

const paths = {
  calendar:"M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4M16 3v4M7 15h2m3 0h2m3 0h1",
  meals:"M4 3v6q0 3 3 3t3-3V3M7 3v18M19 21V3q-5 3-5 11h5",
  progress:"M3 20V5m0 15h18M6 15l5-6 4 3 6-8m-5 0h5v5",
  support:"M5 18q-2 0-2-2V6q0-2 2-2h14q2 0 2 2v10q0 2-2 2h-8l-5 4v-4ZM8 9h8m-8 4h5",
  left:"m15 5-7 7 7 7",right:"m9 5 7 7-7 7",plus:"M12 5v14M5 12h14",more:"M4 7h16M4 12h16M4 17h16",
  workout:"M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12M1 12h4m14 0h4",
  solo:"M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20v-2a7 6 0 0 1 14 0v2",
  group:"M11 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM2 20v-2a6 5 0 0 1 12 0v2M15 5a3 3 0 0 1 0 6m2 2q5 0 5 6",
};
function Icon({name}:{name:keyof typeof paths}){
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
const tabs = {calendar:"Calendar",meals:"Meals",progress:"Progress",support:"Ask Rowan"};
type View = keyof typeof tabs | "workout"|"appointment"|"edit"|"more";
type Props = {scope:string; developer?:boolean; routines:Routine[]; demo?:DemoStore};

export function PersonalTraining() {
  const auth = useAuth();
  if (auth.status !== "signed_in" || !auth.userId) return null;
  return <Pilot key={auth.userId} scope={"personal/"+auth.userId} developer={auth.profile?.isSuperAdmin===true} routines={[]}/>;
}
export function SampleCalendar() {
  const {state,store}=useDemo();
  return <Pilot scope="sample" routines={state ? routinesFor(state,DEMO_CLIENT_ID) : []} demo={store}/>;
}
export function PracticeCalendar() {
  return <Pilot scope="practice" routines={[]}/>;
}
function resetSample(scope:"sample"|"practice") {
  const keys=Object.keys(localStorage).filter(key=>key.startsWith("jkr.gym.1/"+scope+"/") || key.startsWith("jk:journal:v1:"+scope+":") || key===plannerKey(scope));
  for (const key of keys) localStorage.removeItem(key);
}
export function Pilot(props:Props) {
  return <ScopedPilot key={props.scope} {...props}/>;
}
function ScopedPilot({scope,developer,routines,demo}:Props) {
  const [query,setQuery]=useSearchParams();
  const sample=scope==="sample";
  const practice=scope==="practice";
  const [today,setToday]=useState(()=>dateKey(new Date()));
  const date=query.get("date")||today;
  const day=/^\d{4}-\d\d-\d\d$/.test(date) && dateKey(dateOf(date))===date ? date : today;
  const [{plan,blocked},setPlan]=useState(()=>readPlan(scope,today));
  const [error,setError]=useState("");
  const [draft,setDraft]=useState("");
  const [pending,setPending]=useState(false);
  const [reset,setReset]=useState(false);
  const [month,setMonth]=useState(()=>typeof window.matchMedia==="function" && window.matchMedia("(min-width: 830px)").matches);
  const main=useRef<HTMLElement>(null);
  const returnLift=useRef<string | undefined>(undefined);
  const slots=plan.slots.slice().sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time));
  const selected=slots.filter(s=>s.day===day);
  const active=selected.find(s=>s.id===query.get("id"));
  const status=(s:Slot)=>s.kind==="workout"?workoutStatus(scope,s.day,s.id):"new";
  const requested=query.get("view") as View;
  const view:View=(requested==="appointment" && active && active.kind!=="workout") ||
    (requested==="workout" && active?.kind==="workout") ||
    (requested==="edit" && (!active||status(active)==="new")) || requested==="more" || Object.hasOwn(tabs,requested)
    ? requested : "calendar";
  const summary=journalSummary(scope,day);
  const openNotes=plan.notes.filter(n=>!n.done && !n.draft);
  const editing = view==="support" ? plan.notes.find((n):n is SetNote=>
    !!n.draft && !!n.set && n.id===query.get("id") && n.day===day) : undefined;
  const savedSet = view==="support" && !editing ? plan.notes.find(n=>
    !n.draft && !!n.set && n.id===query.get("id") && n.day===day) : undefined;
  const meetings=slots.filter(s=>s.kind!=="workout" && s.day>=today && s.day!==day);
  const next=slots.filter(s=>s.kind==="workout" && s.day>day && s.day>=today && status(s)!=="done")[0];
  const upcoming=[...meetings.slice(0,2),...(next?[next]:[])].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time));
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone?.replaceAll("_"," ");
  useEffect(()=>{
    const refresh=()=>setToday(dateKey(new Date()));
    const timer=window.setInterval(refresh,60000);
    window.addEventListener("focus",refresh);
    return ()=>{window.clearInterval(timer); window.removeEventListener("focus",refresh);};
  },[]);
  useEffect(()=>{
    if(!blocked) try {
      if (!localStorage.getItem(plannerKey(scope))) localStorage.setItem(plannerKey(scope),JSON.stringify(plan));
    } catch {setError("Browser storage is unavailable. Changes may disappear when you leave.");}
  },[scope,blocked,plan]);
  useEffect(()=>{
    if (main.current) {main.current.focus({preventScroll:true});document.documentElement.scrollTop=0;}
    if (view==="workout" && returnLift.current) {
      const lift=Array.from(main.current?.querySelectorAll<HTMLElement>("[data-lift-key]") ?? [])
        .find(el=>el.dataset.liftKey===returnLift.current);
      lift?.focus({preventScroll:true});
      lift?.scrollIntoView?.({block:"start"});
    }
    returnLift.current=undefined;
    setReset(false);
  },[view,active?.id,editing?.id,savedSet?.id]);
  function update(nextPlan:Planner) {
    if (blocked) {setError("Your stored calendar couldn't be read. No changes were made.");return false;}
    try {localStorage.setItem(plannerKey(scope),JSON.stringify(nextPlan));setPlan({plan:nextPlan,blocked:false}); setError("");return true;}
    catch {setError("Couldn’t save to this browser. Check available storage and try again.");return false;}
  }
  function go(to:View,when=day,id?:string,replace=false) {
    setQuery({date:when,...(to==="calendar"?{}:{view:to}),...(id?{id}:{})},{replace});
  }
  const back=()=>go("calendar");
  const open=(s:Slot)=>go(s.kind==="workout"?"workout":"appointment",s.day,s.id);
  function choose(d:string){
    const events=slots.filter(s=>s.day===d);
    if(events.length===1 && events[0]?.kind==="workout") open(events[0]);
    else go("calendar",d,undefined,true);
  }
  function ask(text:string) {setDraft(text);go("support");}
  function askSet(set:SetContext) {
    const previous=plan.notes.find(n=>n.draft && n.day===day && n.set?.eventId===set.eventId
      && n.set.liftId===set.liftId && n.set.number===set.number && n.set.effort===set.effort);
    if (previous) {go("support",day,previous.id);return;}
    const body="Can we review my "+set.exercise+" from "+fmt(day)+", set "+set.number+" ("+set.effort+")?";
    const note:SetNote={id:crypto.randomUUID(),day,body,done:false,draft:true,set};
    if (update({...plan,notes:[note,...plan.notes]})) go("support",day,note.id);
  }
  /** Save (or update) one meal's question for the next private 1-on-1. Stable id: never a duplicate. */
  function saveMeal(m:{mealId:string; label:string; body:string}) {
    const id="meal-"+m.mealId;
    const prev=plan.notes.find(n=>n.id===id);
    const note:Note={id,day,body:m.body,done:prev?.done??false,meal:{mealId:m.mealId,label:m.label},...(prev?.shared?{shared:true}:{})};
    return update({...plan,notes:[note,...plan.notes.filter(n=>n.id!==id)]});
  }
  function withdrawMeal(mealId:string) {
    return update({...plan,notes:plan.notes.filter(n=>n.id!=="meal-"+mealId)});
  }
  function returnToLog(note:Note) {
    const workout=slots.find(s=>s.kind==="workout" && s.day===note.day && s.id===note.set?.eventId);
    if (workout) {returnLift.current=note.set?.liftId;go("workout",note.day,workout.id,true);}
    else go("calendar",note.day,undefined,true);
  }
  function save(s:Slot) {
    if(update({...plan,slots:[...plan.slots.filter(x=>x.id!==s.id),s]}))go("calendar",s.day,undefined,true);
  }
  function changeNote(note:Note) {return update({...plan,notes:plan.notes.map(n=>n.id===note.id?note:n)});}
  async function share(note:Note) {
    if(!sample || !demo || pending || note.shared || note.draft) return;
    setPending(true);
    try {
      const current=await demo.load();
      if (!current.items.some(i=>i.id===note.id)) await demo.saveDraft({id:note.id,clientId:DEMO_CLIENT_ID,kind:"text",note:note.body,createdAt:new Date().toISOString()});
      await demo.shareItem(note.id,"save_for_call");
      changeNote({...note,shared:true});
    } catch { setError("We couldn't add that question to the sample agenda. It's still in your notes."); }
    finally {setPending(false);}
  }
  const navigation=<nav className="jk-nav" aria-label="My training">{(Object.keys(tabs) as Array<keyof typeof tabs>).map(t=>
    <button key={t} aria-current={view===t || (t==="calendar" && ["workout","appointment","edit"].includes(view))?"page":undefined} onClick={()=>go(t)}><Icon name={t}/>{tabs[t]}</button>)}</nav>;
  function row(s:Slot,showDate=false) {
    const tag=status(s);
    return <div className={"jk-event jk-"+s.kind} key={s.id}>
      <button className="jk-eventlink" onClick={()=>open(s)}>
        <span className="jk-eventicon"><Icon name={s.kind}/></span>
        <span><small>{showDate?fmt(s.day)+" · ":""}{clock(s.time)} · {names[s.kind]}</small><strong>{s.title}</strong></span>
        {tag!=="new" && <small>{tag==="done"?"Done":"Resume"}</small>}<Icon name="right"/>
      </button></div>;
  }
  return <MediaScope.Provider value={scope}><div className="jk">
    <header className="jk-bar"><div>
      <button className="jk-brand" onClick={()=>go("calendar",today)} aria-label="Just Keep Rowan Fitness, today">
        <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="13" fill="#173f34"/><path d="m8 27 8-15h6l-8 15zm9 0 8-15h6l-8 15z" fill="#d9f697"/><path d="m25 25 3-5 4 7h-6z" fill="white"/></svg>
        <span>JUST KEEP ROWAN<small>FITNESS</small></span>
      </button>
      {navigation}
      <button className="jk-more" onClick={()=>go("more")} aria-label="Account and more"><span>{sample?"Sample":practice?"Practice":"My training"}</span><Icon name="more"/></button>
    </div></header>
    <main tabIndex={-1} ref={main} className="jk-shell">
      {(blocked||error) && <p role="alert" className="jk-alert">{error||"Saved data unavailable. Your existing calendar won’t be overwritten."}</p>}
      {view==="calendar" && <>
        <div className="jk-intro">
          <div><p className="jk-eyebrow">{sample?"Sample week":practice?"Client practice":"My training"}</p><h1>Your calendar</h1></div>
          <button className="jk-primary" onClick={()=>go("edit")}><Icon name="plus"/>Add event</button>
        </div>
        <div className="jk-board">
          <div className="jk-leftcol">
            <section className="jk-card jk-cal" aria-label="Training calendar">
              <div className="jk-calhead">
                <h2>{fmt(day,{month:"long",year:"numeric"})}</h2>
                <button className="jk-today" onClick={()=>go("calendar",today,undefined,true)}>Today</button>
                {([-1,1] as const).map(n=><button key={n} className="jk-move" aria-label={(n<0?"Previous ":"Next ")+(month?"month":"week")} onClick={()=>go("calendar",month?shiftMonth(day,n):shift(day,n*7),undefined,true)}><Icon name={n<0?"left":"right"}/></button>)}
              </div>
              <div className="jk-dates">
                {["Mo","Tu","We","Th","Fr","Sa","Su"].map(d=><span key={d}>{d}</span>)}
                {dates(day,month).map(d=>{
                  const events=slots.filter(s=>s.day===d);
                  const kinds=Array.from(new Set(events.map(s=>s.kind)));
                  return <button key={d} className={(d===today?"jk-current ":"")+(month && day.slice(0,7)!==d.slice(0,7)?"jk-dim":"")} aria-pressed={d===day}
                   aria-label={[fmt(d,{weekday:"long",month:"long",day:"numeric",year:"numeric"}),...events.map(s=>names[s.kind]+" "+s.title)].join(", ")}
                   onClick={()=>choose(d)}>{Number(d.slice(-2))}<span className="jk-marks">{kinds.map(k=><i className={"jk-pip jk-"+k} key={k}/>)}</span></button>;
                })}
              </div>
              <div className="jk-legend">{(Object.keys(names) as Kind[]).map(k=><span key={k}><i className={"jk-pip jk-"+k}/>{names[k]}</span>)}
                <button onClick={()=>setMonth(!month)}>{month?"Week":"Month"}</button></div>
            </section>
            {upcoming.length>0 && <section className="jk-card jk-soon"><h2>Coming up</h2>{upcoming.map(s=>row(s,true))}</section>}
          </div>
          <section className="jk-day">
            <div className="jk-dayhead"><h2>{day===today?"Today":fmt(day,{weekday:"long"})}<span>{fmt(day,{month:"short",day:"numeric"})}</span></h2>
              <label className="jk-datepick">Pick date<input aria-label="Choose a day" type="date" value={day} onChange={e=>{if(e.target.value)go("calendar",e.target.value,undefined,true);}}/></label>
            </div>
            {selected.length===0 && <div className="jk-card jk-empty"><h3>No sessions planned</h3><p>Keep it open or plan a workout.</p><button className="jk-text" onClick={()=>go("edit")}>Add a workout or meeting</button></div>}
            {selected.map(s=>s.kind!=="workout" ? <div className="jk-card jk-meet" key={s.id}>{row(s)}</div> :
              <article key={s.id} className="jk-hero">
                <img src={pictures.lift} alt=""/>
                <div><div className="jk-herohead"><span><i className="jk-pip jk-workout"/> Workout · {clock(s.time)}</span>
                  {status(s)==="new" && <button onClick={()=>go("edit",s.day,s.id)}>Edit</button>}</div>
                  <h3>{s.title}</h3>
                  <p>{s.exercises.length ? s.exercises.length+(s.exercises.length===1?" exercise":" exercises") : "Build your workout as you go"} · {status(s)==="done"?"Completed":"Weights in lb"}</p>
                  <button className="jk-start" onClick={()=>open(s)}>{status(s)==="done"?"Review workout":status(s)==="active"?"Resume workout":"Start workout"}<Icon name="right"/></button>
                </div>
              </article>)}
            {routines.length>0 && <div className="jk-card jk-assigned"><h3>From Rowan</h3>{routines.map(r=><button className="jk-text" key={r.id} onClick={()=>{
              const s:Slot={...assigned(r),id:crypto.randomUUID(),kind:"workout",day,time:"17:30"};
              if(update({...plan,slots:[...slots,s]})) open(s);
            }}>Start {r.title}</button>)}</div>}
            <div className="jk-shortcuts">
              <button onClick={()=>go("meals")}><img src={pictures.meal} alt=""/><span><strong>Log a meal</strong><small>{summary.meals?summary.meals+(summary.meals===1?" meal":" meals")+" logged":"Photo or video"}</small></span><Icon name="right"/></button>
              <button onClick={()=>go("progress")}><img src={pictures.gym} alt=""/><span><strong>Progress</strong><small>{summary.weight?summary.weight+" lb":summary.photos?summary.photos+(summary.photos===1?" photo":" photos"):"Photos & weigh-in"}</small></span><Icon name="right"/></button>
            </div>
            <button className="jk-ask" onClick={()=>go("support")}><Icon name="support"/><span><strong>What would Rowan do?</strong><small>{openNotes.length?openNotes.length+" to discuss":"Save a question for your next call"}</small></span><Icon name="right"/></button>
          </section>
        </div>
        <p className="jk-hint">{sample?"Fictional schedule. ":practice?"Practice only. No sign-in or sync. ":""}Times in {zone}. Saved in this browser only.</p>
      </>}
      {view==="workout" && active && <Workout scope={scope} day={day} title={active.title} exercises={active.exercises} targets={active.targets} eventId={active.id} onBack={back} onAsk={ask} onAskSet={askSet}/>}
      {(view==="progress" || view==="meals") && <>
        <div className="jk-jump"><button aria-label="Previous day" onClick={()=>go(view,shift(day,-1))}><Icon name="left"/></button><input aria-label="Journal date" type="date" value={day} onChange={e=>{if(e.target.value)go(view,e.target.value);}}/><button aria-label="Next day" onClick={()=>go(view,shift(day,1))}><Icon name="right"/></button></div>
        <Journal key={scope+day+view} scope={scope} day={day} mode={view} onBack={back} onAsk={ask}
          focus={query.get("id") ?? undefined} saved={new Set(plan.notes.filter(n=>n.meal && n.day===day).map(n=>n.meal!.mealId))}
          onSaveMeal={saveMeal} onWithdrawMeal={withdrawMeal} onOpenCall={()=>go("support",day)}/>
      </>}
      {view==="edit" && <Editor day={day} slot={active} slots={slots} routines={routines} onCancel={back} onSave={save} onDelete={s=>{
        if(status(s)==="new" && update({...plan,slots:slots.filter(x=>x.id!==s.id)}))go("calendar",s.day,undefined,true);
      }}/>}
      {view==="appointment" && active && <section className="jk-card jk-detail">
        <button className="jk-text" onClick={back}>‹ Calendar</button>
        <small className={"jk-kind jk-"+active.kind}><i className={"jk-pip jk-"+active.kind}/>{names[active.kind]}</small>
        <h1>{active.title}</h1><p>{fmt(day)} · {clock(active.time)} · {zone}</p>
        {active.link
          ? <p><a className="jk-primary" href={active.link} target="_blank" rel="noopener noreferrer">Join call<span className="visually-hidden"> (opens {new URL(active.link).hostname} in a new tab)</span></a><br/><small>Opens {new URL(active.link).hostname}. The link is saved on this device only.</small></p>
          : <p>No meeting link yet. Edit the meeting to paste your Meet or Zoom link.</p>}
        {active.kind==="group" && <p>This is a group session. Your private questions, meals and clips are never shared here.</p>}
        <button className={active.link?"jk-text":"jk-primary"} onClick={()=>go("support")}>Prepare for your call ({openNotes.length})</button>
        <button className="jk-text" onClick={()=>go("edit",day,active.id)}>Edit meeting</button>
      </section>}
      {editing && <SetQuestion key={editing.id} scope={scope} note={editing} back={()=>returnToLog(editing)}
        discard={()=>{
          if(update({...plan,notes:plan.notes.filter(n=>n.id!==editing.id)})) returnToLog(editing);
        }}
        save={next=>{
          if (next.draft) return changeNote(next);
          if (!update({...plan,notes:[next,...plan.notes.filter(n=>n.id!==next.id)]})) return false;
          go("support",next.day,next.id,true);
          return true;
        }}/>}
      {view==="support" && !editing && <section className="jk-card jk-detail">
        <button className="jk-text" onClick={back}>‹ Calendar</button><h1>Ask Rowan</h1>
        {savedSet ? <p role="status">Saved for your call. {sample && demo?"Only the question text can go to the sample agenda.": "You can review it here anytime on this device."}</p> : <>
        <p>What would you like to talk through? Save it for your next call. {sample && demo?"You can also add just the text to the sample coach’s agenda.":"These notes stay on this device until you share them yourself."}</p>
        {plan.notes.filter(n=>n.draft).map(note=><div className="jk-note" key={note.id}>
          <small>Private draft · {fmt(note.day)}</small>
          <p>{note.set?.exercise} · Set {note.set?.number} · {note.set?.effort}</p>
          <button className="jk-text" onClick={()=>go("support",note.day,note.id)}>Resume question</button>
        </div>)}
        <form onSubmit={e=>{
          e.preventDefault(); if(!draft.trim()) return;
          if(update({...plan,notes:[{id:crypto.randomUUID(),day,body:draft.trim(),done:false},...plan.notes]})) setDraft("");
        }}><label>Your question<textarea value={draft} placeholder="Can we review my last set together?" maxLength={2000} onChange={e=>setDraft(e.target.value)}/></label>
          <button className="jk-primary" disabled={!draft.trim()}>Save for my call</button></form>
        </>}
        {plan.notes.filter(n=>!n.draft && (!savedSet || n.id===savedSet.id)).map(note=><article key={note.id} className="jk-note"><small>{fmt(note.day)} · {note.done?"Discussed":"For your next call"}</small>
          {note.set && <div className="jk-note-set"><strong>{note.set.exercise} · Set {note.set.number} · {note.set.effort}</strong>
            <SavedSetClip scope={scope} note={{...note,set:note.set}}/>
          </div>}
          <p>{note.body}</p>
          <small>{note.shared?"Added to the sample agenda.":"Saved on this device. Rowan hasn’t received this."}</small><br/>
          {note.meal && <p className="jk-note-set"><strong>{note.meal.label}</strong></p>}
          {note.set && <button className="jk-text" onClick={()=>returnToLog(note)}>Back to workout</button>}
          {note.meal && <button className="jk-text" onClick={()=>go("meals",note.day,note.meal!.mealId)}>Back to meal</button>}
          <button className="jk-text" onClick={()=>changeNote({...note,done:!note.done})}>{note.done?"Reopen":"Mark discussed"}</button>
          {sample && demo && !note.done && (note.shared ? <Link to="/demo/agenda">See sample agenda</Link>:<button className="jk-text" disabled={pending} onClick={()=>void share(note)}>Add to sample agenda</button>)}
          <button className="jk-text" onClick={()=>update({...plan,notes:plan.notes.filter(n=>n.id!==note.id)})}>Remove local note</button>
        </article>)}
        {savedSet && <button className="jk-text" onClick={()=>go("support",day,undefined,true)}>All questions</button>}
        <details><summary>How does sharing work?</summary><p>Recordings, photos and daily logs stay in this browser. They aren’t sent to a coach. If you choose to share a sample question, only its text goes into the local sample agenda. Removing the note leaves that copy intact.</p></details>
      </section>}
      {view==="more" && <section className="jk-card jk-detail">
        <button className="jk-text" onClick={back}>‹ Calendar</button><h1>{sample?"Explore the sample":practice?"Client practice":"My training"}</h1>
        {sample && <><Link to="/demo/practice">Open my practice calendar</Link><p>Start with an empty calendar and try your own routine. Practice entries are separate from this sample and stay in this browser.</p></>}
        {practice && <><Link to="/demo/calendar">Back to the sample calendar</Link><p>This practice space has no login. Anyone using this browser can open it. Use fictional details and sample media only.</p></>}
        {!sample && !practice && <><Link to="/app/account">My account & sign out</Link>{developer && <><Link to="/app/access">Developer access</Link><Link to="/agents">Agents console</Link></>}</>}
        <p>Logs, questions and media stay in this browser on this device. They aren’t encrypted or backed up. Use a private device and keep the originals. Clearing browser data removes your logs.</p>
        {sample && <><Link to="/demo/routines">Coach tools · assign a routine</Link><Link to="/demo/agenda">Sample call agenda</Link><Link to="/demo/today">Explore the full sample week</Link><Link to="/demo/challenge">Challenges & rewards</Link><Link to="/demo/payments">Payments</Link>
          {import.meta.env.SUPABASE_URL && <Link to="/auth/sign-in">Sign in to my training</Link>}
        </>}
        {(sample || practice) && <>
          {reset ? <><p>Remove this {practice?"practice":"sample"} calendar, its workout logs, notes, meals and all attached photos and clips from this browser? Other workspaces stay intact.</p>
          <button className="jk-primary" onClick={async()=>{
            try { const key=practice?"practice":"sample"; await clearCaptures(key); resetSample(key); setPlan(readPlan(key,today)); setError("");go("calendar",today,undefined,true); }
            catch {setError("Could not finish clearing these records. Check your browser storage settings.");}
          }}>Clear {practice?"practice":"sample"} calendar and logs</button><button className="jk-text" onClick={()=>setReset(false)}>Keep my entries</button></>:
          <button className="jk-text" onClick={()=>setReset(true)}>{practice?"Reset practice calendar":"Reset calendar sample"}</button>}</>}
      </section>}
    </main>
  </div></MediaScope.Provider>;
}
