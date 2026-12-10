import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Workout, { workoutStatus } from "../../src/pilot/Workout";

vi.mock("../../src/pilot/Capture", () => ({
  default: (props: { value: string[]; onChange: (refs: string[]) => void; label: string }) =>
    <button onClick={() => props.onChange(["fixture-clip"])}>{props.label} {props.value.length}</button>,
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.localStorage.clear();
});

const props = {
  day: "2026-12-10", eventId: "event1", scope: "sample", title: "Strength",
  exercises: ["Squat"], onBack: vi.fn(), onAsk: vi.fn(),
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const input = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const status = () => workoutStatus(props.scope, props.day, props.eventId);
function log() {
  input("Squat set 1 lb", "52.5");
  input("Squat set 1 reps", "8");
  click("Complete Squat set 1");
}

describe("Calendar workout log", () => {
  it("retains drafts, reopens completed sessions and isolates account and event data", () => {
    const ui = render(<Workout {...props}/>);
    expect(status()).toBe("new");
    log();
    expect(status()).toBe("active");
    click("Squat form 0");
    ui.rerender(<Workout {...props} scope="sample-other"/>);
    expect(value("Squat set 1 lb")).toBe("");
    expect(screen.getByText("Squat form 0")).toBeTruthy();
    ui.rerender(<Workout {...props} eventId="event2"/>);
    expect(value("Squat set 1 reps")).toBe("");
    ui.rerender(<Workout {...props}/>);
    expect(value("Squat set 1 lb")).toBe("52.5");
    expect(screen.getByText("Squat form 1")).toBeTruthy();
    expect(screen.queryByText("Remove exercise")).toBeNull();
    click("Finish workout");
    expect(status()).toBe("done");
    expect(screen.getByText("420")).toBeTruthy();
    click("Edit workout");
    expect(status()).toBe("active");
  });

  it("copies previous results only from a finished earlier workout for the same client", () => {
    const ui = render(<Workout {...props}/>);
    log();
    ui.rerender(<Workout {...props} day="2026-12-11"/>);
    expect(screen.queryByText("52.5 × 8")).toBeNull();
    ui.rerender(<Workout {...props}/>);
    click("Finish workout");
    ui.rerender(<Workout {...props} day="2026-12-09"/>);
    expect(screen.queryByText("52.5 × 8")).toBeNull();
    ui.rerender(<Workout {...props} day="2026-12-11" scope="sample-other"/>);
    expect(screen.queryByText("52.5 × 8")).toBeNull();
    ui.rerender(<Workout {...props} day="2026-12-11"/>);
    click("Use previous 52.5 × 8 for Squat set 1");
    expect(value("Squat set 1 lb")).toBe("52.5");
    expect(value("Squat set 1 reps")).toBe("8");
    click("Finish workout");
    expect(screen.getByRole("alert").textContent).toContain("Check off");
  });

  it("validates a set, supports undo, adding exercises, and a rest timer", () => {
    vi.useFakeTimers();
    render(<Workout {...props}/>);
    input("Squat set 1 lb", "-1");
    input("Squat set 1 reps", "1.1");
    click("Complete Squat set 1");
    expect(screen.getByRole("alert").textContent).toContain("whole number");
    log();
    click("Complete Squat set 1");
    expect(screen.getByText("0 of 3 sets complete")).toBeTruthy();
    click("+ Add set");
    input("Squat set 4 lb", "15");
    click("Remove last set");
    click("Undo removed set");
    expect(value("Squat set 4 lb")).toBe("15");
    input("Exercise name", "Bench press");
    click("+ Add exercise");
    expect(screen.getByLabelText("Bench press set 1 reps")).toBeTruthy();
    click("Rest 60 seconds");
    expect(screen.getByRole("timer").textContent).toContain("1:00");
    click("+15s");
    expect(screen.getByRole("timer").textContent).toContain("1:15");
    click("Stop");
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("shows assigned goals and counts timed sets separately from reps", () => {
    render(<Workout {...props} exercises={["Plank"]} targets={[{ sets: 1, reps: "30 s", load: "bodyweight", cue: "Steady" }]}/>);
    expect(screen.getByText("Steady")).toBeTruthy();
    expect(screen.queryByLabelText("Plank set 2 seconds")).toBeNull();
    input("Plank set 1 lb", "0");
    input("Plank set 1 seconds", "32");
    click("Complete Plank set 1");
    click("Finish workout");
    expect(screen.getByText("seconds").textContent).toBe("32 seconds");
    expect(screen.queryByText("lb lifted")).toBeNull();
  });

  it("preserves inputs on a storage failure and lets the client retry", () => {
    render(<Workout {...props}/>);
    const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    input("Squat set 1 lb", "45");
    expect(screen.getByRole("alert").textContent).toContain("Storage is unavailable");
    expect(value("Squat set 1 lb")).toBe("45");
    save.mockRestore();
    click("Retry save");
    expect(status()).toBe("active");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
