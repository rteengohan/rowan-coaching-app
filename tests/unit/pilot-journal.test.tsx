import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Journal, { journalSummary } from "../../src/pilot/Journal";
import { deleteCapture } from "../../src/pilot/Capture";

vi.mock("../../src/pilot/Capture", () => ({
  default: ({ label, accept, value, onChange }: {
    label: string; accept: string; value: string[]; onChange: (refs: string[]) => void;
  }) => <button onClick={() => onChange([...value, "jkr/v1/tester/" + label + "-" + value.length])}>{label} ({accept})</button>,
  MediaPreview: ({ mediaRef }: { mediaRef: string }) => <span>{mediaRef}</span>,
  deleteCapture: vi.fn(async () => {}),
}));
const day = "2026-12-10";
const scope = "tester";
const props = { scope, day, mode: "meals" as const, onBack: vi.fn(), onAsk: vi.fn() };
const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("calendar journal", () => {
  it("persists a media-only meal immediately and keeps unknown calories out of the balance", () => {
    const view = render(<Journal {...props} />);
    fill("Daily calorie target", "2,100");
    click("Meal photo or video (both)");
    expect(journalSummary(scope, day).meals).toBe(1);
    expect(journalSummary("another", day).meals).toBe(0);
    expect(journalSummary(scope, "2026-12-09").meals).toBe(0);
    expect(screen.getByText(/1 meal needs a calorie count/)).toBeTruthy();
    view.unmount();
    render(<Journal {...props} />);
    expect(screen.getByText("jkr/v1/tester/Meal photo or video-0")).toBeTruthy();
    expect(screen.getByText(/Calories unknown/)).toBeTruthy();
    click(/^Edit /);
    fill("Name", "Lunch");
    fill("Calories per serving", "200");
    fill("Servings eaten", "1.5");
    click("Use 300 calories");
    expect(screen.getByText("1,800")).toBeTruthy();
    click("Done");
    click("+ Add a meal or snack");
    fill("Name", "Dinner");
    fill("Calories", "2000");
    expect(screen.getByText("Above target")).toBeTruthy();
    expect(screen.getByText("200")).toBeTruthy();
    expect(journalSummary(scope, day).meals).toBe(2);
    click("What would Rowan do? (whole day)");
    expect(props.onAsk).toHaveBeenCalledWith(expect.stringContaining("2,300 calories"));
    click(/^Edit .*Lunch/);
    click("Delete meal");
    expect(deleteCapture).not.toHaveBeenCalled();
    click("Yes, delete");
    expect(deleteCapture).toHaveBeenCalledWith("jkr/v1/tester/Meal photo or video-0");
    expect(journalSummary(scope, day).meals).toBe(1);
  });

  it("never deletes an image reference from another account", async () => {
    render(<Journal {...props} scope="another" />);
    click("Meal photo or video (both)");
    click("Delete meal");
    click("Yes, delete");
    expect(await screen.findByText(/couldn’t erase all/)).toBeTruthy();
    expect(deleteCapture).not.toHaveBeenCalled();
  });

  it("keeps weigh-in photos separate from progress comparisons by date and account", () => {
    const view = render(<Journal {...props} mode="progress" />);
    fill("Weight (lb)", "158.5");
    click("Scale photo (photo)");
    click("Progress photos (photo)");
    expect(journalSummary(scope, day)).toEqual({ weight: "158.5", photos: 2, meals: 0 });
    view.rerender(<Journal {...props} mode="progress" day="2026-12-15" />);
    expect(screen.queryByText("Compare photos")).toBeNull();
    click("Progress photos (photo)");
    expect(screen.getByText("Compare photos")).toBeTruthy();
    expect((screen.getByLabelText("First photo date") as HTMLSelectElement).value).toBe(day);
    expect((screen.getByLabelText("Second photo date") as HTMLSelectElement).value).toBe("2026-12-15");
    fill("First photo date", "2026-12-15");
    expect((screen.getByLabelText("Second photo date") as HTMLSelectElement).value).toBe(day);
    view.rerender(<Journal {...props} mode="progress" scope="tester:another" />);
    expect(screen.queryByText("Compare photos")).toBeNull();
    expect(screen.queryByText(/158.5 lb/)).toBeNull();
  });

  it("rejects invalid entries and never counts a negative calorie entry as food eaten", () => {
    const view = render(<Journal {...props} />);
    fill("Calories", "-30");
    expect(screen.getByText(/nonnegative/)).toBeTruthy();
    expect(screen.getByText(/needs a calorie count/)).toBeTruthy();
    view.rerender(<Journal {...props} mode="progress" />);
    fill("Weight (lb)", "0");
    expect(journalSummary(scope, day).weight).toBe("");
    expect(screen.getByRole("alert").textContent).toContain("above zero");
  });

  it("retains an unsaved edit on quota failure and supports retry", () => {
    render(<Journal {...props} />);
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("storage full"); });
    fill("Notes", "Remember this snack");
    expect(screen.getByRole("alert").textContent).toContain("haven’t been saved");
    expect(journalSummary(scope, day).meals).toBe(0);
    click("Try again");
    expect(journalSummary(scope, day).meals).toBe(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("preserves unreadable data", () => {
    const key = "jk:journal:v1:tester:2026-12-10";
    localStorage.setItem(key, "{");
    render(<Journal {...props} />);
    expect(screen.getByRole("alert").textContent).toContain("couldn’t open");
    expect(localStorage.getItem(key)).toBe("{");
  });
});
