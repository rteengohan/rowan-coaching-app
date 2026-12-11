import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Journal, { journalSummary } from "../../src/pilot/Journal";
import { readPlan } from "../../src/pilot/planner";

// Synthetic data only. Capture is mocked: a click "adds" one fake media reference.
vi.mock("../../src/pilot/Capture", () => ({
  default: ({ label, value, onChange }: { label: string; value: string[]; onChange: (refs: string[]) => void }) =>
    <button onClick={() => onChange([...value, "jkr/v1/tester/" + label + "-" + value.length])}>{"add " + label}</button>,
  MediaPreview: ({ mediaRef }: { mediaRef: string }) => <span>{mediaRef}</span>,
  deleteCapture: vi.fn(async () => {}),
}));

const day = "2026-12-10";
const scope = "tester";
const key = "jk:journal:v1:tester:" + day;
const base = () => ({ scope, day, mode: "meals" as const, onBack: vi.fn(), onAsk: vi.fn(), onSaveMeal: vi.fn(() => true), onWithdrawMeal: vi.fn(() => true), onOpenCall: vi.fn() });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

describe("meal-to-meeting flow", () => {
  it("photo first; choosing a type and cancelling leaves no phantom entry", () => {
    render(<Journal {...base()} />);
    expect(screen.getByRole("button", { name: "add Meal photo or video" })).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Snack"));
    click("Close");
    expect(journalSummary(scope, day).meals).toBe(0);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("supports several snacks with type, time and thumbnail, sorted by time", () => {
    render(<Journal {...base()} />);
    fireEvent.click(screen.getByLabelText("Snack"));
    fill("Time", "15:30");
    click("add Meal photo or video");
    click("Done");
    click("+ Add a meal or snack");
    fireEvent.click(screen.getByLabelText("Snack"));
    fill("Time", "10:05");
    click("add Meal photo or video");
    click("Done");
    expect(journalSummary(scope, day).meals).toBe(2);
    const labels = screen.getAllByText(/^Snack · /).map(e => e.textContent);
    expect(labels).toEqual(["Snack · 10:05 AM", "Snack · 3:30 PM"]);
  });

  it("a tracker screenshot is a distinct entry that never adds to totals; unknown isn't zero", () => {
    render(<Journal {...base()} />);
    fill("Name", "Oats");
    fill("Calories", "400");
    click("Done");
    click("+ Add a meal or snack");
    fireEvent.click(screen.getByLabelText("Tracker screenshot"));
    expect(screen.queryByLabelText("Calories")).toBeNull(); // no retyping the tracker's numbers
    click("add Tracker screenshot");
    click("Done");
    fill("Daily calorie target", "1500");
    expect(screen.getByText("1,100")).toBeTruthy(); // 1500 - 400; the tracker entry is not counted or "missing"
    expect(screen.getByText("Not added to totals")).toBeTruthy();
    expect(screen.queryByText(/needs a calorie count/)).toBeNull();
  });

  it("an editable private question stays linked to the exact meal across reload, then is saved for the 1-on-1", () => {
    const props = base();
    const view = render(<Journal {...props} />);
    fill("Name", "Oats");
    fill("Calories", "1200");
    click("Done");
    fill("Daily calorie target", "1500");
    click(/^What would Rowan do\? Breakfast|^What would Rowan do\? (Lunch|Dinner|Snack)/);
    fill("What would Rowan do?", "300 left tonight. What could I choose?");
    fireEvent.click(screen.getByLabelText(/Include today’s numbers/));
    click("Save question");
    expect(screen.getByText(/Private draft on this device/)).toBeTruthy();
    view.unmount();

    render(<Journal {...props} />);
    expect(screen.getByText("300 left tonight. What could I choose?")).toBeTruthy();
    expect(screen.getByText(/Logged 1,200 calories, of my 1,500 target, 300 left/)).toBeTruthy();
    // Cancel keeps the saved question unchanged.
    click("Add what I chose");
    fill(/What I chose/, "Something I won't keep");
    click("Cancel");
    expect(screen.queryByText("Something I won't keep")).toBeNull();
    click("Add what I chose");
    fill(/What I chose/, "Greek yogurt and berries");
    click("Save question");
    click("Save for my next 1-on-1");
    const stored = JSON.parse(localStorage.getItem(key)!);
    expect(props.onSaveMeal).toHaveBeenCalledWith({
      mealId: stored.meals[0].id,
      label: expect.stringContaining("Oats"),
      body: expect.stringContaining("What I chose: Greek yogurt and berries"),
    });
    expect(stored.meals[0].question.body).toBe("300 left tonight. What could I choose?");
  });

  it("deleting a meal withdraws its call copy; another scope sees nothing", () => {
    const props = base();
    render(<Journal {...props} saved={new Set()} />);
    fill("Name", "Oats");
    click("Done");
    const id = JSON.parse(localStorage.getItem(key)!).meals[0].id;
    cleanup();
    render(<Journal {...props} saved={new Set([id])} />);
    click(/^Edit /);
    click("Delete meal");
    click("Yes, delete");
    expect(props.onWithdrawMeal).toHaveBeenCalledWith(id);
    expect(journalSummary("someone-else", day).meals).toBe(0);
  });

  it("clearing every field of a saved meal also withdraws its call note; bad stored types are rejected", () => {
    const props = base();
    render(<Journal {...props} saved={new Set()} />);
    fill("Name", "Toast");
    click("Done");
    const id = JSON.parse(localStorage.getItem(key)!).meals[0].id;
    cleanup();
    render(<Journal {...props} saved={new Set([id])} />);
    click(/^Edit /);
    fill("Name", "");
    expect(props.onWithdrawMeal).toHaveBeenCalledWith(id);
    expect(journalSummary(scope, day).meals).toBe(0);
    localStorage.setItem(key, JSON.stringify({ meals: [{ id: "x", name: "A", calories: "", notes: "", media: [], kind: "constructor" }], target: "", weight: "", scale: [], photos: [] }));
    expect(journalSummary(scope, day).meals).toBe(0); // unreadable entry is not trusted
  });

  it("legacy entries without type, time or question still load", () => {
    localStorage.setItem(key, JSON.stringify({ meals: [{ id: "m1", name: "Lunch", calories: "500", notes: "", media: [] }], target: "", weight: "", scale: [], photos: [] }));
    render(<Journal {...base()} />);
    expect(screen.getByText("Meal: Lunch")).toBeTruthy();
    expect(journalSummary(scope, day).meals).toBe(1);
  });

  it("the planner accepts a meal call note and rejects a malformed one", () => {
    const plan = { slots: [], notes: [{ id: "meal-m1", day, body: "Q", done: false, meal: { mealId: "m1", label: "Dinner · 7:00 PM" } }] };
    localStorage.setItem("jkr.plan.1/" + encodeURIComponent(scope), JSON.stringify(plan));
    expect(readPlan(scope, day).blocked).toBe(false);
    localStorage.setItem("jkr.plan.1/" + encodeURIComponent(scope), JSON.stringify({ slots: [], notes: [{ ...plan.notes[0], meal: { mealId: 5 } }] }));
    expect(readPlan(scope, day).blocked).toBe(true);
  });
});
