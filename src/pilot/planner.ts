import { seedWeek } from "../demo/seed.ts";
import { poundLoad } from "../domain/pounds.ts";
import { formatLoad } from "../domain/coaching.ts";
import type { Routine } from "../domain/types.ts";

export const names = { workout: "Workout", solo: "1-on-1", group: "Group" };
export type Kind = keyof typeof names;
export type Target = {sets:number; reps:string; load?:string; cue?:string};
export type Slot = {id:string; day:string; title:string; time:string; kind:Kind; exercises:string[]; targets?:Target[]; link?:string};
/** A private meeting link (e.g. Google Meet or Zoom): https only, no credentials, at most 500 characters. */
export function safeLink(raw:string):string|null {
  const text=raw.trim();
  if (!text || text.length>500) return null;
  try {
    const u=new URL(text);
    return u.protocol==="https:" && !u.username && !u.password && u.hostname.includes(".") ? u.toString() : null;
  } catch { return null; }
}
/** A snapshot survives corrections to the underlying log. A clip stays in scoped IndexedDB. */
export type SetContext = {
  eventId:string; liftId:string; exercise:string; number:number; effort:string; clip?:string;
};
/** A meal question saved for the next private 1-on-1: points back to the exact meal on its day. */
export type MealRef = {mealId:string; label:string};
export type Note = {id:string; day:string; body:string; done:boolean; shared?:boolean; set?:SetContext; draft?:boolean; meal?:MealRef};
export type SetNote = Note & {set:SetContext};
function validNoteContext(n:Note) {
  if (n.draft !== undefined && typeof n.draft !== "boolean") return false;
  if (n.draft && (!n.set || n.shared || n.done)) return false;
  if (n.meal !== undefined && (!n.meal || typeof n.meal.mealId!=="string" || typeof n.meal.label!=="string" || n.set!==undefined || n.draft)) return false;
  if (n.set === undefined) return true;
  const s=n.set;
  return s && typeof s.eventId==="string" && typeof s.liftId==="string"
    && typeof s.exercise==="string" && Number.isSafeInteger(s.number) && s.number>0
    && typeof s.effort==="string" && (s.clip===undefined || typeof s.clip==="string");
}
export type Planner = {slots:Slot[]; notes:Note[]};
const two = (n:number) => String(n).padStart(2,"0");
export const dateKey = (d:Date) => d.getFullYear()+"-"+two(d.getMonth()+1)+"-"+two(d.getDate());
export const dateOf = (day:string) => new Date(day+"T12:00:00");
export const shift = (day:string,delta:number) => {
  const d=dateOf(day); d.setDate(d.getDate()+delta); return dateKey(d);
};
export function shiftMonth(day:string,delta:number) {
  const d=dateOf(day), n=d.getDate();
  d.setDate(1); d.setMonth(d.getMonth()+delta);
  const last = new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  d.setDate(Math.min(last,n)); return dateKey(d);
}
export function dates(day:string,month:boolean) {
  const first = month ? day.slice(0,8)+"01" : day;
  const start = shift(first,-((dateOf(first).getDay()+6)%7));
  const next = shiftMonth(first,1);
  const days:string[]=[];
  for (let i=0; i<42 && (i<7 || (month && (i%7!==0 || shift(start,i)<next))); i++) days.push(shift(start,i));
  return days;
}
export const fmt = (day:string,opts:Intl.DateTimeFormatOptions={weekday:"short",month:"short",day:"numeric"})=>dateOf(day).toLocaleDateString("en-US",opts);
export const clock = (time:string) => (Number(time.slice(0,2))%12 || 12)+time.slice(2)+(time<"12:00"?" AM":" PM");
export const plannerKey = (scope:string)=>"jkr.plan.1/"+encodeURIComponent(scope);
export const assigned = (r:Routine) => ({
  title:r.title,exercises:r.exercises.map(e=>e.name),
  targets:r.exercises.map(e=>{
    const ex=poundLoad(e);
    return {sets:ex.sets,reps:ex.reps,load:formatLoad(ex.load,ex.unit),cue:ex.cue || ex.explanation};
  }),
});
export function starter(today:string, sample:boolean):Planner {
  const slots:Slot[]=[];
  if (sample) {
    const full = seedWeek.workout.exercises;
    const nextCall = new Date(seedWeek.nextCall.startUtc);
    for(let w=-2;w<=4;w++){
      const base=shift(today,7*w);
      const add=(delta:number,kind:Kind,time:string,title:string,exercises:string[]=[],targets?:Target[])=>{
        const day=shift(base,delta);
        slots.push({day,id:kind+"-"+day,time,title,kind,exercises,targets});
      };
      add(0,"workout","17:30","Full-body strength",full.map(e=>e.name),full.map(e=>({sets:e.sets,reps:e.reps,load:e.load,cue:e.notes})));
      add(2,"workout","10:00","Upper-body strength",["Dumbbell bench press","One-arm dumbbell row","Lateral raise","Biceps curl"]);
      add(4,"workout","08:30","Legs & core",["Goblet squat","Romanian deadlift","Reverse lunge","Glute bridge"]);
      add(5,"group","18:30","Group check-in");
      const day=shift(dateKey(nextCall),w*7);
      slots.push({day,id:"solo-"+day,time:two(nextCall.getHours())+":"+two(nextCall.getMinutes()),title:"Check-in with Rowan",kind:"solo",exercises:[]});
    }
  }
  return {slots,notes:[]};
}
export function readPlan(scope:string,today:string) {
  const fallback=starter(today,scope==="sample");
  try {
    const raw = localStorage.getItem(plannerKey(scope));
    if (!raw) return {plan:fallback,blocked:false};
    const plan:Planner=JSON.parse(raw);
    const validDay=(day:string)=>typeof day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(dateOf(day))===day;
    if (!Array.isArray(plan.slots)||!Array.isArray(plan.notes)
      ||plan.notes.some(n=>!n || typeof n.id!=="string"||typeof n.body!=="string"||typeof n.done!=="boolean"||!validDay(n.day)||!validNoteContext(n))
      ||plan.slots.some(s=>!s||!Array.isArray(s.exercises)||s.exercises.some(ex=>typeof ex!=="string")
      || !Object.hasOwn(names,s.kind)||typeof s.title!=="string"||typeof s.id!=="string"
      || (s.targets!==undefined && (!Array.isArray(s.targets)||s.targets.some(t=>!t||!Number.isInteger(t.sets)
        ||typeof t.reps!=="string" || (t.load!=null&&typeof t.load!=="string") || (t.cue!=null && typeof t.cue!=="string"))))
      || (s.link!==undefined && (s.kind==="workout" || typeof s.link!=="string" || safeLink(s.link)===null))
      || !validDay(s.day)||typeof s.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))) throw Error();
    return {plan,blocked:false};
  } catch {return {plan:fallback,blocked:true};}
}
