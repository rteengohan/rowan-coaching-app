import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createDemoStore } from "../../src/demo/store.ts";
import { DEMO_CLIENT_ID, PILOT_CLIENTS, createInitialState } from "../../src/demo/seed.ts";
import { coachVisibleItems } from "../../src/domain/handoff.ts";
import {
  CoachingRuleError,
  assertCreditable,
  challengeScore,
  foodNumbers,
  leaderboard,
  makeSetEntry,
  routinesFor,
} from "../../src/domain/coaching.ts";
import { requestCall, unconfiguredProvider, type VideoProvider } from "../../src/video/calls.ts";
import type { FoodEntry } from "../../src/domain/types.ts";

const MARLO = PILOT_CLIENTS[1]!.id;
const SASHA = PILOT_CLIENTS[2]!.id;
let n = 0;
const fresh = () => createDemoStore({ dbName: `wf-${Date.now()}-${n++}` });

describe("routines are isolated per client", () => {
  it("Juniper never sees a routine assigned to another pilot client", () => {
    const s = createInitialState();
    expect(s.routines.some((r) => r.assignedTo === MARLO)).toBe(true);
    expect(routinesFor(s, DEMO_CLIENT_ID)).toEqual([]);
    expect(routinesFor(s, MARLO)).toHaveLength(1);
  });
});

describe("actual sets are separate from the prescription", () => {
  const base = { day: "2026-12-10", clientId: DEMO_CLIENT_ID, routineId: "r1", exerciseId: "e1", setIndex: 1 };
  it("records reps and load with its unit, and marks corrections", () => {
    const first = makeSetEntry({ ...base, reps: 10, load: 25, unit: "lb" }, undefined, "2026-12-10T12:00:00Z");
    expect(first).toMatchObject({ reps: 10, load: 25, unit: "lb", loggedAt: "2026-12-10T12:00:00Z" });
    expect(first.correctedAt).toBeUndefined();
    const fixed = makeSetEntry({ ...base, reps: 12, load: 25, unit: "lb" }, first, "2026-12-10T12:05:00Z");
    expect(fixed).toMatchObject({ id: first.id, reps: 12, loggedAt: first.loggedAt, correctedAt: "2026-12-10T12:05:00Z" });
  });
  it("never infers a missing load and rejects impossible values", () => {
    expect(() => makeSetEntry({ ...base, reps: 8, load: null, unit: "kg" }, undefined, "t")).toThrow(CoachingRuleError);
    expect(() => makeSetEntry({ ...base, reps: 8, load: 10, unit: "bodyweight" }, undefined, "t")).toThrow(CoachingRuleError);
    expect(() => makeSetEntry({ ...base, reps: Number.NaN, load: 10, unit: "kg" }, undefined, "t")).toThrow(CoachingRuleError);
    expect(makeSetEntry({ ...base, reps: 15, load: null, unit: "bodyweight" }, undefined, "t").load).toBeNull();
  });
  it("persists, survives a new store instance, and Undo removes only that set", async () => {
    const dbName = `wf-persist-${n++}`;
    const store = createDemoStore({ dbName });
    await store.load();
    const a = makeSetEntry({ ...base, setIndex: 0, reps: 10, load: 20, unit: "kg" }, undefined, "t");
    const b = makeSetEntry({ ...base, setIndex: 1, reps: 9, load: 20, unit: "kg" }, undefined, "t");
    await store.upsert("setEntries", a);
    await store.upsert("setEntries", b);
    await store.remove("setEntries", a.id);
    const again = await createDemoStore({ dbName }).load();
    expect(again.setEntries.map((e) => e.setIndex)).toEqual([1]);
  });
});

describe("drafts and media stay private", () => {
  it("discarding deletes only a draft; a shared item can't be discarded", async () => {
    const store = fresh();
    await store.load();
    await store.saveDraft({ id: "d1", clientId: DEMO_CLIENT_ID, kind: "video", mediaRef: "blob:a", createdAt: "t" });
    await store.saveDraft({ id: "d2", clientId: DEMO_CLIENT_ID, kind: "video", mediaRef: "blob:b", createdAt: "t", context: { exerciseName: "Squat", setNumber: 2 } });
    await store.shareItem("d2", "send_now");
    await expect(store.discardDraft("d2")).rejects.toThrow();
    await store.discardDraft("d1");
    const s = await store.load();
    expect(s.items.map((i) => i.id)).toEqual(["d2"]);
    expect(s.items[0]!.context).toEqual({ exerciseName: "Squat", setNumber: 2 });
  });
  it("sharing one clip never exposes a sibling draft or its media to the coach", async () => {
    const store = fresh();
    await store.load();
    await store.saveDraft({ id: "a", clientId: DEMO_CLIENT_ID, kind: "video", mediaRef: "blob:shared", createdAt: "t" });
    await store.saveDraft({ id: "b", clientId: DEMO_CLIENT_ID, kind: "video", mediaRef: "blob:private", createdAt: "t" });
    await store.shareItem("a", "send_now");
    const visible = coachVisibleItems(await store.load());
    expect(visible.map((i) => i.id)).toEqual(["a"]);
    expect(JSON.stringify(visible)).not.toContain("blob:private");
  });
});

describe("What Would Rowan Do? numbers", () => {
  const e = (kcal: number | null): FoodEntry => ({
    id: String(Math.random()), clientId: DEMO_CLIENT_ID, loggedAt: "t", source: "manual", productName: "x",
    portion: { amount: 1, unit: "serving" }, nutrients: { energyKcal: kcal, protein: null, carbs: null, fat: null }, isEstimate: true,
  });
  it("counts unknown calories instead of treating them as zero", () => {
      expect(foodNumbers([e(500), e(null), e(250.4)], 2000)).toEqual({ targetKcal: 2000, loggedKcal: 750, unknownEntries: 1, estimatedEntries: 2, remainingKcal: null });
    });
    it("labels estimates without changing the value of confirmed entries", () => {
      expect(foodNumbers([{...e(1100), isEstimate:false}, e(300)], 2000)).toEqual({targetKcal:2000,loggedKcal:1400,unknownEntries:0,estimatedEntries:1,remainingKcal:600});
  });
  it("has no remaining amount without a self-entered target", () => {
    expect(foodNumbers([e(300)], null).remainingKcal).toBeNull();
  });
});

describe("consistency challenge", () => {
  const ch = "c1";
  const start = "2026-12-07";
  const end = "2026-12-13";
  it("refuses future days and days outside the challenge", () => {
    expect(() => assertCreditable("2026-12-11", "2026-12-10", start, end)).toThrow(/once they've happened/);
    expect(() => assertCreditable("2026-12-01", "2026-12-10", start, end)).toThrow(CoachingRuleError);
    expect(() => assertCreditable("2026-12-10", "2026-12-10", start, end)).not.toThrow();
  });
  it("scores only this client's past days, once per day", () => {
    const checkins = [
      { id: "1", challengeId: ch, day: "2026-12-08", done: true, clientId: DEMO_CLIENT_ID },
      { id: "2", challengeId: ch, day: "2026-12-08", done: true, clientId: DEMO_CLIENT_ID },
      { id: "3", challengeId: ch, day: "2026-12-12", done: true, clientId: DEMO_CLIENT_ID },
      { id: "4", challengeId: ch, day: "2026-12-09", done: true, clientId: MARLO },
    ];
    expect(challengeScore(checkins, DEMO_CLIENT_ID, ch, "2026-12-10", start, end)).toBe(1);
  });
  it("the leaderboard shows opted-in aliases and points only", () => {
    const rows = leaderboard(
      [
        { id: "x", clientId: MARLO, challengeId: ch, alias: "Iron Otter", leaderboard: true, joinedAt: "t" },
        { id: "y", clientId: SASHA, challengeId: ch, alias: "Morning Lark", leaderboard: false, joinedAt: "t" },
      ],
      [{ id: "4", challengeId: ch, day: "2026-12-09", done: true, clientId: MARLO }],
      ch, "2026-12-10", start, end,
    );
    expect(rows).toEqual([{ alias: "Iron Otter", clientId: MARLO, points: 1 }]);
    expect(JSON.stringify(rows)).not.toMatch(/Marlo|Sasha/);
  });
  it("a reward record is keyed per client and challenge, so it can be earned once", async () => {
    const store = fresh();
    await store.load();
    const r = { id: `${DEMO_CLIENT_ID}:${ch}`, clientId: DEMO_CLIENT_ID, challengeId: ch, reward: "playlist", earnedAt: "t1" };
    await store.upsert("rewards", r);
    await store.upsert("rewards", { ...r, earnedAt: "t2" });
    expect((await store.load()).rewards).toHaveLength(1);
  });
});

describe("video call boundary", () => {
  const known = PILOT_CLIENTS.map((c) => c.id);
  it("the unconfigured provider never pretends to connect", async () => {
    const r = await requestCall(unconfiguredProvider, { kind: "one_to_one", hostId: "coach", invitees: [DEMO_CLIENT_ID] }, known);
    expect(r.status).toBe("needs_account");
  });
  it("refuses invalid invitations before any provider is called", async () => {
    let calls = 0;
    const fake: VideoProvider = { configured: true, async createRoom(req) { calls++; return { status: "created", roomId: "r", privateRoom: true, allowed: req.invitees }; } };
    expect((await requestCall(fake, { kind: "one_to_one", hostId: "coach", invitees: [DEMO_CLIENT_ID, MARLO] }, known)).status).toBe("refused");
    expect((await requestCall(fake, { kind: "group", hostId: "coach", invitees: [DEMO_CLIENT_ID, "outsider"] }, known)).status).toBe("refused");
    expect(calls).toBe(0);
    const ok = await requestCall(fake, { kind: "group", hostId: "coach", invitees: [DEMO_CLIENT_ID, MARLO] }, known);
    expect(ok).toEqual({ status: "created", roomId: "r", privateRoom: true, allowed: [DEMO_CLIENT_ID, MARLO] });
  });
});

describe("persistence of the new collections", () => {
  it("a reload keeps items and has every new collection (old-shape upgrade itself is covered in store-collections.test.ts)", async () => {
    const { createDemoStore: make } = await import("../../src/demo/store.ts");
    const dbName = `wf-mig-${n++}`;
    const s1 = make({ dbName });
    await s1.load();
    await s1.saveDraft({ id: "keep", clientId: DEMO_CLIENT_ID, kind: "text", note: "hi", createdAt: "t" });
    const s2 = await make({ dbName }).load();
    expect(s2.items.map((i) => i.id)).toContain("keep");
    for (const k of ["routines", "setEntries", "challengeEnrollments", "rewards", "packages"] as const) expect(Array.isArray(s2[k])).toBe(true);
  });
});
