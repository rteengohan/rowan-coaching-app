import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { createDemoStore } from "../../src/demo/store";
import type { DemoStore } from "../../src/demo/store-contract";
import { Pilot } from "../../src/pilot/Pilot";
import { plannerKey, readPlan } from "../../src/pilot/planner";

// The media suite tests the Blob player itself. Here, assert which references can reach it.
vi.mock("../../src/pilot/Capture", async importOriginal => ({
  ...await importOriginal<typeof import("../../src/pilot/Capture")>(),
  MediaPreview: ({mediaRef}:{mediaRef:string}) => <span data-testid="preview">{mediaRef}</span>,
}));
vi.mock("../../src/auth/AuthProvider.tsx",()=>({useAuth:()=>({status:"signed_out"})}));
vi.mock("../../src/demo/useDemo.ts",()=>({useDemo:()=>({})}));

const day="2026-12-10", personal="personal/client-a", eventId="strength";
const route="/app?date="+day+"&view=workout&id="+eventId;
const base=(scope:string)=>"jkr/v1/"+encodeURIComponent(scope)+"/clip/";
const logKey=(scope:string)=>"jkr.gym.1/"+encodeURIComponent(scope)+"/"+day+"/"+eventId;
function seed(scope:string) {
  localStorage.setItem(plannerKey(scope), JSON.stringify({notes:[],slots:[
    {day,id:eventId,title:"Strength",time:"09:00",kind:"workout",exercises:["Bench press","Plank"]},
  ]}));
  localStorage.setItem(logKey(scope), JSON.stringify({finished:false,restEnds:0,lifts:[
    {id:"planned-0",name:"Bench press", note:"Do not share this note",
      media:[base(scope)+"a",base(scope)+"b",base("other-user")+"z","jkr/v1/"+encodeURIComponent(scope)+"/photo/p"],
      sets:[{lb:"95",reps:"8",done:true},{lb:"100",reps:"6",done:true},{lb:"120",reps:"3",done:false}]},
    {id:"planned-1",name:"Plank",note:"",media:[base(scope)+"x"],target:{sets:1,reps:"30 sec"},
      sets:[{lb:"0",reps:"32",done:true}]},
  ]}));
}
function Location() {return <output data-testid="url">{useLocation().search}</output>;}
const tree=(scope:string, url=route, demo?:DemoStore) =>
  <MemoryRouter initialEntries={[url]}><Pilot scope={scope} routines={[]} demo={demo}/><Location/></MemoryRouter>;
const click=(name:string)=>fireEvent.click(screen.getByRole("button",{name}));
const change=(label:string,value:string)=>fireEvent.change(screen.getByLabelText(label),{target:{value}});
const body=()=>(screen.getByLabelText("Your question") as HTMLTextAreaElement).value;
const note=(scope=personal)=>readPlan(scope,day).plan.notes[0]!;
const clipLabel="Clip to review on this device";
const url=()=>"/app"+screen.getByTestId("url").textContent;
afterEach(()=>{cleanup();localStorage.clear();vi.restoreAllMocks();});

describe("Private workout questions",()=>{
  it("selects a checked set and an explicit matching clip, survives reload, and returns to the saved workout",()=>{
    seed(personal);
    const first=render(tree(personal));
    expect(screen.queryByRole("option",{name:/Set 3/})).toBeNull();
    change("Set to discuss for Bench press","1");
    click("Ask Rowan about Bench press set 1");
    expect(body()).toContain("Bench press");
    expect(body()).toContain("set 1 (95 lb × 8 reps)");
    expect(body()).not.toContain("Do not share");
    expect(screen.queryByTestId("preview")).toBeNull();
    expect(screen.getAllByRole("option")).toHaveLength(3);
    change(clipLabel,base(personal)+"b");
    change("Your question","What about my grip?");
    expect(note().draft).toBe(true);
    expect(note().set?.clip).toBe(base(personal)+"b");
    const address=url();
    expect(address).not.toMatch(/grip|clip|bench|95|client-a/i);
    first.unmount();
    render(tree(personal,address));
    expect(body()).toBe("What about my grip?");
    expect(screen.getByTestId("preview").textContent).toBe(base(personal)+"b");
    click("Save for my call");
    expect(note().draft).toBe(false);
    expect(screen.getByText(/Saved for your call/)).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Add to sample agenda"})).toBeNull();
    click("Back to workout");
    expect(document.activeElement?.textContent).toBe("Bench press");
    expect((screen.getByLabelText("Bench press set 1 lb") as HTMLInputElement).value).toBe("95");
    expect(screen.getByRole("button",{name:"Complete Bench press set 1"}).getAttribute("aria-pressed")).toBe("true");
  });
  it("restores only the original scope, recognizes timed bodyweight sets, and discards without touching the log",()=>{
    seed(personal);seed("practice");
    const original=localStorage.getItem(logKey(personal));
    const app=render(tree(personal));
    click("Ask Rowan about Plank set 1");
    expect(body()).toContain("Bodyweight × 32 sec");
    change("Your question","My private plank question");
    click("‹ Back to workout");
    click("Ask Rowan about Plank set 1");
    expect(body()).toBe("My private plank question");
    expect(readPlan(personal,day).plan.notes).toHaveLength(1);
    app.rerender(tree("practice"));
    expect(body()).toBe("");
    expect(screen.queryByText(/My private plank/)).toBeNull();
    app.rerender(tree(personal));
    click("Ask Rowan");
    click("Resume question");
    click("Discard draft");click("Discard question");
    expect(readPlan(personal,day).plan.notes).toHaveLength(0);
    expect(localStorage.getItem(logKey(personal))).toBe(original);
  });
  it("does not replace a deleted clip with another recording or lose the question",()=>{
    seed(personal);const first=render(tree(personal));
    click("Ask Rowan about Bench press set 2");
    change(clipLabel,base(personal)+"a");
    const address=url();first.unmount();
    const data=JSON.parse(localStorage.getItem(logKey(personal))!);
    data.lifts[0].media=[base(personal)+"b"];
    localStorage.setItem(logKey(personal),JSON.stringify(data));
    render(tree(personal,address));
    expect(screen.getByText(/original clip is unavailable/)).toBeTruthy();
    expect(screen.queryByTestId("preview")).toBeNull();
    click("Save for my call");
    expect(note().set?.clip).toBeUndefined();
    expect(note().body).toContain("100 lb × 6 reps");
  });
  it("never auto-shares or copies the exercise note, clip or other context into the sample coach’s inbox",async()=>{
    const demo=createDemoStore({dbName:"test-set-"+crypto.randomUUID()});
    const original=(await demo.load()).items;
    seed("sample");render(tree("sample",route,demo));
    click("Ask Rowan about Bench press set 2");
    change(clipLabel,base("sample")+"b");
    expect(screen.queryByRole("button",{name:"Add to sample agenda"})).toBeNull();
    change("Your question","Check my grip?");
    click("Save for my call");
    expect((await demo.load()).items).toEqual(original);
    click("Add to sample agenda");
    await screen.findByRole("link",{name:"See sample agenda"});
    const item=(await demo.load()).items.find(i=>i.id===note("sample").id);
    expect(item).toMatchObject({kind:"text",note:"Check my grip?",shareMode:"save_for_call"});
    expect(JSON.stringify(item)).not.toMatch(/jkr\/v1|Do not share|Bench press|100 lb/);
  });
  it("keeps a failed edit in view and lets the client retry saving it",()=>{
    seed(personal);render(tree(personal));
    click("Ask Rowan about Bench press set 2");
    const problem=vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("full");});
    change("Your question","Can we talk about tempo?");
    expect(body()).toContain("tempo");
    expect(note().body).not.toContain("tempo");
    problem.mockRestore();
    click("Retry saving draft");
    expect(note().body).toContain("tempo");
  });
});
