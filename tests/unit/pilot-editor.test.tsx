import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Editor from "../../src/pilot/Editor";
import type { Slot } from "../../src/pilot/planner";
import type { Routine } from "../../src/domain/types";

afterEach(cleanup);
const prior: Slot = { id:"prev", day:"2026-12-08", time:"11:30", title:"Leg day", kind:"workout", exercises:["Squat"], targets:[{sets:3,reps:"8",load:"95 lb"}] };
const routine: Routine = { id:"coach-plan", title:"Upper body", updatedAt:"2026-12-07", assignedTo:"example",
  exercises:[{ id:"row", name:"Row", sets:3, reps:"8–10", load:10, unit:"kg" }] };
function show(slot?:Slot) {
  const onSave = vi.fn<(slot:Slot)=>void>(), onDelete = vi.fn<(slot:Slot)=>void>(), onCancel=vi.fn();
  render(<Editor day="2026-12-10" slots={[prior]} routines={[routine]} slot={slot} onSave={onSave} onCancel={onCancel} onDelete={onDelete} />);
  return {onSave,onDelete,onCancel};
}
const click = (name:string) => fireEvent.click(screen.getByRole("button",{name}));
const enter = (label:string, value:string) => fireEvent.change(screen.getByLabelText(label),{target:{value}});

describe("local calendar editor", () => {
  it("saves a manually planned workout for the selected day", () => {
    const {onSave} = show();
    enter("Title"," Quick session ");
    enter("Exercises","Bench press\n  \n Row ");
    click("Save event");
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      id:expect.any(String),day:"2026-12-10", exercises:["Bench press","Row"], title:"Quick session", kind:"workout",
    }));
  });
  it("copies an assigned prescription in pounds without writing to the coach’s plan", () => {
    const {onSave}=show();
    fireEvent.change(screen.getByRole("combobox"), {target:{value:"coach/coach-plan"}});
    click("Save event");
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({title:"Upper body", exercises:["Row"], targets:[{sets:3,reps:"8–10",load:"22 lb"}]});
    expect(routine.exercises[0]?.unit).toBe("kg");
  });
  it("copies a previous plan under a fresh ID and leaves the original untouched", () => {
    const {onSave}=show();
    fireEvent.change(screen.getByRole("combobox"), {target:{value:"reuse/prev"}});
    click("Save event");
    const saved=onSave.mock.calls[0]?.[0];
    expect(saved?.id).not.toBe(prior.id);
    expect(saved?.targets).toEqual(prior.targets);
    expect(saved?.exercises).not.toBe(prior.exercises);
  });
  it("moves an event with its identity and prescription intact", () => {
    const {onSave}=show(prior);
    enter("Date","2026-12-16");
    enter("Time","18:15");
    click("Save changes");
    expect(onSave).toHaveBeenCalledWith({...prior, day:"2026-12-16", time:"18:15"});
  });
  it.each([["Group","group"],["1-on-1","solo"]])("keeps a %s reminder free of workout details", (name,kind) => {
    const {onSave}=show(prior);
    click(name!);
    expect(screen.getByText(/won’t invite/)).toBeTruthy();
    click("Save changes");
    expect(onSave.mock.calls[0]?.[0]).toMatchObject({kind,exercises:[]});
    expect(onSave.mock.calls[0]?.[0]?.targets).toBeUndefined();
    expect(onSave.mock.calls[0]?.[0]?.title).not.toBe(prior.title);
  });
  it("requires a second action to remove a single planned event", () => {
    const {onDelete,onSave}=show(prior);
    click("Remove event");
    click("Keep event");
    expect(onDelete).not.toHaveBeenCalled();
    click("Remove event");
    click("Confirm removal");
    expect(onDelete).toHaveBeenCalledWith(prior);
    expect(onSave).not.toHaveBeenCalled();
  });
});
