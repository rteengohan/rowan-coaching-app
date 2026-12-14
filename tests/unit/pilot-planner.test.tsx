import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoStore } from "../../src/demo/store";
import { DEMO_CLIENT_ID } from "../../src/demo/seed";
import { dates, plannerKey, readPlan, shift, shiftMonth, starter } from "../../src/pilot/planner";
import { PersonalTraining, Pilot } from "../../src/pilot/Pilot";

const auth = vi.hoisted(() => ({
  status: "signed_in", userId: "client-a", profile: { isCoach: false, isSuperAdmin: false },
}));
vi.mock("../../src/auth/AuthProvider.tsx", () => ({ useAuth: () => auth }));
const ask = "Will you check my squat video at our next call?";
const day = "2026-12-10";
const initial = "/app?date=" + day;
const personal = () => <MemoryRouter initialEntries={[initial]}><PersonalTraining /></MemoryRouter>;
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", {name}));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), {target: {value}});
const read = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

beforeEach(() => {
  auth.status = "signed_in";
  auth.userId = "client-a";
  auth.profile = { isCoach: false, isSuperAdmin: false };
});
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

describe("calendar dates", () => {
  it("starts weeks on Monday across year boundaries and advances in local calendar days", () => {
    expect(dates("2027-01-01", false)).toEqual([
      "2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03",
    ]);
    expect(shift("2026-03-08", 1)).toBe("2026-03-09");
    expect(shift("2026-11-01", 1)).toBe("2026-11-02");
    expect(shiftMonth("2028-01-31", 1)).toBe("2028-02-29");
    expect(shiftMonth("2027-03-31", -1)).toBe("2027-02-28");
  });

  it("covers each month exactly once with complete calendar rows, including six-week months", () => {
    const feb = dates("2028-02-29", true);
    expect(feb[0]).toBe("2028-01-31");
    expect(feb.at(-1)).toBe("2028-03-05");
    expect(feb.filter(d => d.startsWith("2028-02-"))).toHaveLength(29);
    const may = dates("2027-05-03", true);
    expect(may).toHaveLength(42);
    expect(new Set(may).size).toBe(42);
    expect(may.at(-1)).toBe("2027-06-06");
  });

  it("places all three session types only in the sample", () => {
    expect(starter(day, false)).toEqual({ slots: [], notes: [] });
    const sample = starter(day, true);
    expect(new Set(sample.slots.map(s => s.kind))).toEqual(new Set(["workout", "solo", "group"]));
    expect(sample.slots.find(s => s.day === day && s.kind === "workout")?.exercises.length).toBeGreaterThan(0);
  });
});

describe("calendar access and navigation", () => {
  it("renders no personal schedule without both an authenticated status and user id", () => {
    auth.status = "signed_out";
    const app = render(personal());
    expect(screen.queryByRole("main")).toBeNull();
    auth.status = "signed_in";
    auth.userId = "";
    app.rerender(personal());
    expect(screen.queryByRole("main")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("starts a signed-in client with an empty calendar and restricts console links to the developer", () => {
    localStorage.setItem(plannerKey("sample"), JSON.stringify(starter(day, true)));
    const app = render(personal());
    expect(screen.getByText("No sessions planned")).toBeTruthy();
    expect(screen.queryByText("Full-body strength")).toBeNull();
    click("Account and more");
    expect(screen.getByRole("link", {name:"My account & sign out"}).getAttribute("href")).toBe("/app/account");
    expect(screen.queryByRole("link", {name:"Agents console"})).toBeNull();
    auth.profile.isCoach = true;
    app.rerender(personal());
    expect(screen.queryByRole("link", {name:"Developer access"})).toBeNull();
    expect(screen.queryByRole("link", {name:"Agents console"})).toBeNull();
    auth.profile.isSuperAdmin = true;
    app.rerender(personal());
    expect(screen.getByRole("link", {name:"Agents console"}).getAttribute("href")).toBe("/agents");
    expect(screen.getByRole("link", {name:"Developer access"}).getAttribute("href")).toBe("/app/access");
  });

  it("opens a scheduled workout directly from its date, then resumes the correct saved set after reload", () => {
    const app = render(personal());
    click("Add event");
    fill("Date", "2026-12-11");
    fill("Title", "Pull session");
    fill("Exercises", "Bent-over row\nHammer curl");
    click("Save event");
    expect(read("Choose a day")).toBe("2026-12-11");
    fill("Choose a day", day);
    expect(screen.getByText("No sessions planned")).toBeTruthy();
    click(/^Friday, December 11, 2026, Workout Pull session/);
    expect(screen.getByRole("heading", {name:"Pull session"})).toBeTruthy();
    expect(screen.getByRole("group", {name:"Hammer curl form"})).toBeTruthy();
    fill("Bent-over row set 1 lb", "55");
    fill("Bent-over row set 1 reps", "8");
    click("Complete Bent-over row set 1");
    click("‹ Calendar");
    expect(screen.getByRole("button", {name:"Resume workout"})).toBeTruthy();
    app.unmount();
    const reopened = render(personal());
    click(/^Friday, December 11, 2026, Workout Pull session/);
    expect(read("Bent-over row set 1 lb")).toBe("55");
    expect(read("Bent-over row set 1 reps")).toBe("8");
    click("Finish workout");
    click("Back to calendar");
    expect(screen.getByRole("button", {name:"Review workout"})).toBeTruthy();
    auth.userId = "client-b";
    reopened.rerender(personal());
    expect(screen.getByText("No sessions planned")).toBeTruthy();
    expect(screen.queryByText("Pull session")).toBeNull();
  });

  it("keeps individual and group appointments distinct and gives a choice on mixed days", () => {
    render(personal());
    for (const [kind, title, time] of [["1-on-1","Technique check","08:00"],["Group","Squad call","13:00"],["Workout","Legs","16:00"]] as const) {
      click("Add event");
      click(kind);
      fill("Title", title);
      fill("Time", time);
      click("Save event");
    }
    click(/^Thursday, December 10, 2026, 1-on-1 Technique check, Group Squad call, Workout Legs/);
    expect(screen.getByRole("button", {name:"Start workout"})).toBeTruthy();
    click(/^1:00 PM · Group\s*Squad call/);
    expect(screen.getByRole("heading", {name:"Squad call"})).toBeTruthy();
    expect(screen.getByText(/This is a group session/)).toBeTruthy();
    expect(screen.getByText(/No meeting link yet/)).toBeTruthy();
    click("Prepare for your call (0)");
    fill("Your question", ask);
    click("Save for my call");
    expect(screen.queryByRole("button", {name:"Add to sample agenda"})).toBeNull();
    expect(readPlan("personal/client-a", day).plan.notes[0]?.body).toBe(ask);
    click("Mark discussed");
    expect(readPlan("personal/client-a", day).plan.notes[0]?.done).toBe(true);
  });

  it("carries the selected date into meals and progress and reflects a weigh-in on the right day", () => {
    render(personal());
    if (screen.queryByRole("button", {name:"Month"})) click("Month");
    click("Next month");
    expect(read("Choose a day")).toBe("2027-01-10");
    click("Progress");
    expect(read("Journal date")).toBe("2027-01-10");
    click("Previous day");
    fill("Weight (lb)", "164.5");
    click("Calendar");
    expect(read("Choose a day")).toBe("2027-01-09");
    expect(screen.getByRole("button", {name:/Progress\s*164\.5 lb/})).toBeTruthy();
    click("Meals");
    expect(read("Journal date")).toBe("2027-01-09");
    click("Next day");
    click("Calendar");
    expect(screen.queryByRole("button", {name:/Progress\s*164\.5 lb/})).toBeNull();
  });

  it("shares only an explicitly selected sample question with the local coach agenda", async () => {
    const store = createDemoStore({dbName:"test-planner-" + crypto.randomUUID()});
    const before = (await store.load()).items;
    render(<MemoryRouter initialEntries={["/demo/calendar"]}><Pilot scope="sample" routines={[]} demo={store} /></MemoryRouter>);
    click("Ask Rowan");
    fill("Your question", ask);
    click("Save for my call");
    expect((await store.load()).items).toEqual(before);
    click("Add to sample agenda");
    const link = await screen.findByRole("link", {name:"See sample agenda"});
    expect(link.getAttribute("href")).toBe("/demo/agenda");
    const shared = (await store.load()).items.filter(i => i.note === ask);
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({clientId:DEMO_CLIENT_ID, kind:"text", shareMode:"save_for_call"});
    expect(readPlan("sample", day).plan.notes[0]?.shared).toBe(true);
    click("Remove local note");
    expect((await store.load()).items.filter(i => i.note === ask)).toHaveLength(1);
    click("Account and more");
    expect(within(screen.getByRole("main")).queryByRole("link", {name:"Agents console"})).toBeNull();
  });

  it("resets only the sample calendar, preserving signed-in logs, notes and journal entries", async () => {
    const personalKey = plannerKey("personal/client-a");
    const saved = JSON.stringify({slots:[], notes:[{id:"a",day,body:ask,done:false}]});
    localStorage.setItem(personalKey, saved);
    const personalGym = "jkr.gym.1/personal%2Fclient-a/" + day + "/one";
    const personalJournal = "jk:journal:v1:personal%2Fclient-a:" + day;
    const sampleGym = "jkr.gym.1/sample/" + day + "/one";
    const sampleJournal = "jk:journal:v1:sample:" + day;
    for (const key of [personalGym,personalJournal,sampleGym,sampleJournal]) localStorage.setItem(key, "retained");
    render(<MemoryRouter><Pilot scope="sample" routines={[]} /></MemoryRouter>);
    click("Account and more");
    click("Reset calendar sample");
    click("Clear sample calendar and logs");
    expect(await screen.findByRole("heading", {name:"Your calendar"})).toBeTruthy();
    expect(localStorage.getItem(personalKey)).toBe(saved);
    expect(localStorage.getItem(personalGym)).toBe("retained");
    expect(localStorage.getItem(personalJournal)).toBe("retained");
    expect(localStorage.getItem(sampleGym)).toBeNull();
    expect(localStorage.getItem(sampleJournal)).toBeNull();
  });

  it("refuses to overwrite a broken on-device calendar", () => {
    const key = plannerKey("personal/client-a");
    const broken = '{"slots":[],"notes":[null]}';
    localStorage.setItem(key, broken);
    expect(readPlan("personal/client-a", day).blocked).toBe(true);
    render(personal());
    expect(screen.getByRole("alert")).toBeTruthy();
    click("Add event");
    fill("Title", "Should not overwrite data");
    click("Save event");
    expect(localStorage.getItem(key)).toBe(broken);
  });
});
