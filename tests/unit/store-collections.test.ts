import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createDemoStore } from "../../src/demo/store.ts";
import { DEMO_CLIENT_ID, createInitialState } from "../../src/demo/seed.ts";
import type { DemoState } from "../../src/demo/store-contract.ts";
import type { FoodEntry, WeighIn } from "../../src/domain/types.ts";

let counter = 0;
function freshDbName() {
  return `rowan-demo-w2-test-${Date.now()}-${counter++}`;
}

/** Write a raw record straight into the demo DB, as an older app version would have. */
async function writeRaw(dbName: string, record: unknown): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(dbName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(record, "state");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

function food(id: string, productName = "Fictional oat bar"): FoodEntry {
  return {
    id,
    clientId: DEMO_CLIENT_ID,
    loggedAt: "2026-12-10T12:00:00Z",
    source: "manual",
    productName,
    portion: { amount: 1, unit: "serving" },
    nutrients: { energyKcal: 180, protein: null, carbs: 30, fat: null },
    isEstimate: true,
  };
}

describe("Wave 2 demo store collections", () => {
  it("seed has the Wave 2 defaults: prefs, 2 sample payments, 2 reminders, 1 welcome", async () => {
    const s = await createDemoStore({ dbName: freshDbName() }).load();
    expect(s.prefs).toEqual({ weighInsEnabled: false, tz: "America/New_York", quietHours: { start: "21:00", end: "07:00" } });
    expect(s.weighIns).toEqual([]);
    expect(s.foodEntries).toEqual([]);
    expect(s.payments).toHaveLength(2);
    for (const p of s.payments) {
      expect(p.reference).toMatch(/sample/i);
      expect(p.periodMonth).toMatch(/^\d{4}-\d{2}$/);
      expect(p.amountCents).toBe(22500);
    }
    expect(s.payments.map((p) => [p.method, p.status])).toEqual([["zelle", "verified"], ["card", "paid"]]);
    expect(s.reminders.map((r) => r.kind).sort()).toEqual(["checkin", "workout"]);
    expect(s.notifications).toHaveLength(1);
    expect(s.notifications[0]?.kind).toBe("welcome");
  });

  it("upsert inserts then updates by id, and remove deletes once (second remove is a no-op)", async () => {
    const store = createDemoStore({ dbName: freshDbName() });
    await store.load();
    const seen: DemoState[] = [];
    store.subscribe((s) => seen.push(s));

    const id = crypto.randomUUID();
    await store.upsert("foodEntries", food(id));
    await store.upsert("foodEntries", food(id, "Fictional oat bar, half"));
    const w: WeighIn = { id: crypto.randomUUID(), clientId: DEMO_CLIENT_ID, value: 70.5, unit: "kg", measuredAt: "2026-12-10T07:00:00Z" };
    await store.upsert("weighIns", w);
    let s = await store.load();
    expect(s.foodEntries).toHaveLength(1);
    expect(s.foodEntries[0]?.productName).toBe("Fictional oat bar, half");
    expect(s.weighIns).toEqual([w]);

    expect(await store.remove("foodEntries", id)).toBe(true);
    const notifiedBefore = seen.length;
    expect(await store.remove("foodEntries", id)).toBe(false);
    expect(seen.length).toBe(notifiedBefore); // no-op does not notify
    s = await store.load();
    expect(s.foodEntries).toEqual([]);
    expect(s.weighIns).toHaveLength(1);
  });

  it("writes persist across store instances (same device DB)", async () => {
    const dbName = freshDbName();
    const a = createDemoStore({ dbName });
    await a.load();
    const id = crypto.randomUUID();
    await a.upsert("checkinSubmissions", { id, weekOf: "2026-12-07", answers: [{ questionId: "q1", text: "Fictional answer" }], submittedAt: "2026-12-10T12:00:00Z" });
    const s = await createDemoStore({ dbName }).load();
    expect(s.checkinSubmissions.map((c) => c.id)).toEqual([id]);
  });

  it("migration: a stored Wave 1 state loads with Wave 2 keys defaulted and keeps its items", async () => {
    const dbName = freshDbName();
    const full = createInitialState();
    const wave1: Record<string, unknown> = {
      version: 4,
      role: "coach",
      items: [{ id: "old-item", clientId: DEMO_CLIENT_ID, kind: "text", note: "Fictional old draft", status: "draft", createdAt: "2026-12-01T10:00:00Z" }],
      coachActions: [],
      followUps: [],
      workoutLogs: full.workoutLogs,
      checkinAnswers: [],
      messages: full.messages,
    };
    await writeRaw(dbName, { schema: 1, state: wave1 });

    const s = await createDemoStore({ dbName }).load();
    expect(s.version).toBe(4); // not reseeded
    expect(s.role).toBe("coach");
    expect(s.items.map((i) => i.id)).toEqual(["old-item"]);
    expect(s.prefs.quietHours).toEqual({ start: "21:00", end: "07:00" });
    expect(Array.isArray(s.foodEntries)).toBe(true);
    expect(s.payments).toHaveLength(2);

    // The upgrade was persisted: a fresh instance sees the same, still with the old item.
    const again = await createDemoStore({ dbName }).load();
    expect(again.items.map((i) => i.id)).toEqual(["old-item"]);
    expect(again.prefs.weighInsEnabled).toBe(false);
  });

  it("setPrefs merges, persists and notifies", async () => {
    const dbName = freshDbName();
    const store = createDemoStore({ dbName });
    await store.load();
    let notified = 0;
    store.subscribe(() => notified++);
    const p = await store.setPrefs({ weighInsEnabled: true, quietHours: { start: "22:00" } });
    expect(p).toEqual({ weighInsEnabled: true, tz: "America/New_York", quietHours: { start: "22:00", end: "07:00" } });
    expect(notified).toBe(1);
    const s = await createDemoStore({ dbName }).load();
    expect(s.prefs).toEqual(p);
  });

  it("reset restores the seed for Wave 2 collections and prefs", async () => {
    const store = createDemoStore({ dbName: freshDbName() });
    const before = await store.load();
    await store.upsert("foodEntries", food(crypto.randomUUID()));
    await store.remove("payments", before.payments[0]!.id);
    await store.setPrefs({ weighInsEnabled: true });
    const after = await store.reset();
    expect(after.version).toBe(before.version + 1);
    expect(after.foodEntries).toEqual([]);
    expect(after.payments.map((p) => p.id)).toEqual(before.payments.map((p) => p.id));
    expect(after.prefs.weighInsEnabled).toBe(false);
  });
});
