import { describe, expect, it } from "vitest";
import {
  applyQuietHours,
  buildIcs,
  deliveriesFromNotifications,
  dueDeliveries,
  formatForViewer,
  nextOccurrences,
  notificationIdFor,
} from "../../src/reminders/dispatcher.ts";
import type { Reminder } from "../../src/domain/types.ts";

const NY = "America/New_York";
const quiet = { start: "21:00", end: "07:00" };

function rem(over: Partial<Reminder>): Reminder {
  return { id: "r1", kind: "workout", localTime: "07:30", tz: NY, days: [0, 1, 2, 3, 4, 5, 6], enabled: true, ...over };
}
const ctx = (over = {}) => ({ recipientId: "client-1", quietHours: quiet, checkinSubmissions: [], workoutLogs: [], ...over });

describe("nextOccurrences and DST (America/New_York)", () => {
  it("spring-forward: 02:30 does not exist on 2027-03-14 and shifts forward to 03:30 EDT", () => {
    const r = rem({ localTime: "02:30", days: [0] });
    expect(nextOccurrences(r, "2027-03-13T12:00:00Z", 1)).toEqual(["2027-03-14T07:30:00.000Z"]);
  });

  it("fall-back: 01:30 on 2027-11-07 happens twice and uses the first (EDT)", () => {
    const r = rem({ localTime: "01:30", days: [0] });
    expect(nextOccurrences(r, "2027-11-06T12:00:00Z", 1)).toEqual(["2027-11-07T05:30:00.000Z"]);
  });

  it("keeps the same local time across the change", () => {
    const r = rem({ localTime: "07:30", days: [6, 1] });
    const out = nextOccurrences(r, "2027-03-12T00:00:00Z", 3);
    // Sat Mar 13 EST (12:30Z), Mon Mar 15 EDT (11:30Z), Sat Mar 20 EDT (11:30Z)
    expect(out).toEqual(["2027-03-13T12:30:00.000Z", "2027-03-15T11:30:00.000Z", "2027-03-20T11:30:00.000Z"]);
  });

  it("returns nothing for a disabled reminder", () => {
    expect(nextOccurrences(rem({ enabled: false }), "2027-01-01T00:00:00Z", 3)).toEqual([]);
  });
});

describe("applyQuietHours", () => {
  it("defers 22:00 local across midnight to 07:00 the next morning", () => {
    expect(applyQuietHours("2027-01-06T03:00:00Z", NY, quiet)).toBe("2027-01-06T12:00:00.000Z");
  });
  it("defers 03:00 local to 07:00 the same morning", () => {
    expect(applyQuietHours("2027-01-06T08:00:00Z", NY, quiet)).toBe("2027-01-06T12:00:00.000Z");
  });
  it("leaves daytime alone", () => {
    expect(applyQuietHours("2027-01-06T17:00:00Z", NY, quiet)).toBe("2027-01-06T17:00:00Z");
  });
});

describe("dueDeliveries", () => {
  const now = "2027-01-06T13:00:00Z"; // Wed 08:00 EST
  const wed = rem({ days: [3] });

  it("is due once the local time has passed, and dedupes by reminder + local date", () => {
    const first = dueDeliveries([wed], [], now, ctx());
    expect(first.due).toHaveLength(1);
    expect(first.due[0]?.dueSlot).toBe("r1@2027-01-06");
    const second = dueDeliveries([wed], first.due, "2027-01-06T13:15:00Z", ctx());
    expect(second.due).toHaveLength(0);
    expect(second.skipped[0]?.code).toBe("duplicate");
  });

  it("dedupes through notification ids as well (what the demo page stores)", () => {
    const first = dueDeliveries([wed], [], now, ctx());
    const notes = first.due.map((d) => ({ id: notificationIdFor(d), createdAt: now }));
    expect(dueDeliveries([wed], deliveriesFromNotifications(notes), now, ctx()).due).toHaveLength(0);
  });

  it("never sends inside quiet hours, and explains why", () => {
    const night = rem({ localTime: "22:00", days: [2] }); // Tue 22:00 EST
    const during = dueDeliveries([night], [], "2027-01-06T03:30:00Z", ctx());
    expect(during.due).toHaveLength(0);
    expect(during.skipped[0]?.code).toBe("quiet_hours");
    expect(during.skipped[0]?.reason).toMatch(/quiet hours/i);
    const after = dueDeliveries([night], [], "2027-01-06T12:05:00Z", ctx());
    expect(after.due).toHaveLength(1);
    expect(after.due[0]?.dueUtc).toBe("2027-01-06T12:00:00.000Z");
  });

  it("stops when this week's check-in is already submitted", () => {
    const checkin = rem({ id: "c1", kind: "checkin", localTime: "18:00", days: [0] });
    const sunNow = "2027-01-10T23:05:00Z"; // Sun 18:05 EST, week of Mon 2027-01-04
    expect(dueDeliveries([checkin], [], sunNow, ctx()).due).toHaveLength(1);
    const done = dueDeliveries([checkin], [], sunNow, ctx({ checkinSubmissions: [{ weekOf: "2027-01-04" }] }));
    expect(done.due).toHaveLength(0);
    expect(done.skipped[0]?.code).toBe("complete");
  });

  it("stops when today's workout is logged, but not for yesterday's log", () => {
    const logged = ctx({ workoutLogs: [{ loggedAt: "2027-01-06T12:45:00Z" }] });
    expect(dueDeliveries([wed], [], now, logged).skipped[0]?.code).toBe("complete");
    const yesterday = ctx({ workoutLogs: [{ loggedAt: "2027-01-05T12:45:00Z" }] });
    expect(dueDeliveries([wed], [], now, yesterday).due).toHaveLength(1);
  });
});

describe("formatForViewer", () => {
  const utc = "2027-01-10T23:00:00Z";
  it("shows both zones when they differ", () => {
    const s = formatForViewer(utc, "America/Los_Angeles", NY);
    expect(s).toContain("PST");
    expect(s).toContain("EST");
  });
  it("shows one zone when they match", () => {
    const s = formatForViewer(utc, NY, NY);
    expect(s).toContain("EST");
    expect(s).not.toContain("(");
  });
});

describe("buildIcs", () => {
  it("writes the correct UTC DTSTART and DTEND", () => {
    const ics = buildIcs(
      { id: "m1", title: "Weekly call, with Coach", startUtc: "2027-01-11T15:00:00.000Z", durationMinutes: 30 },
      "2027-01-01T00:00:00Z",
    );
    expect(ics).toContain("DTSTART:20270111T150000Z");
    expect(ics).toContain("DTEND:20270111T153000Z");
    expect(ics).toContain("SUMMARY:Weekly call\\, with Coach");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });
});
