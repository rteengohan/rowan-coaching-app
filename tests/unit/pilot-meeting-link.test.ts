import { afterEach, describe, expect, it } from "vitest";
import { readPlan, safeLink } from "../../src/pilot/planner";

// Synthetic meeting links only.
afterEach(() => localStorage.clear());

describe("private meeting links", () => {
  it("accepts https meeting links and normalises them", () => {
    expect(safeLink("  https://meet.google.com/abc-defg-hij ")).toBe("https://meet.google.com/abc-defg-hij");
    expect(safeLink("https://zoom.us/j/123456789?pwd=synthetic")).toBe("https://zoom.us/j/123456789?pwd=synthetic");
  });
  it.each(["", "http://zoom.us/j/1", "javascript:alert(1)", "data:text/html,x", "https://user:pw@zoom.us/j/1", "zoom.us/j/1", "https://localhost/x", "https://" + "a".repeat(600) + ".com"])(
    "refuses %j", (raw) => { expect(safeLink(raw)).toBeNull(); },
  );
  it("stored plans with an unsafe link, or a link on a workout, are not trusted", () => {
    const key = "jkr.plan.1/tester";
    const slot = { id: "m1", day: "2026-12-14", title: "Weekly call", time: "17:00", kind: "solo", exercises: [] };
    localStorage.setItem(key, JSON.stringify({ slots: [{ ...slot, link: "https://meet.google.com/abc" }], notes: [] }));
    expect(readPlan("tester", "2026-12-14").blocked).toBe(false);
    localStorage.setItem(key, JSON.stringify({ slots: [{ ...slot, link: "javascript:alert(1)" }], notes: [] }));
    expect(readPlan("tester", "2026-12-14").blocked).toBe(true);
    localStorage.setItem(key, JSON.stringify({ slots: [{ ...slot, kind: "workout", link: "https://meet.google.com/abc" }], notes: [] }));
    expect(readPlan("tester", "2026-12-14").blocked).toBe(true);
  });
});
