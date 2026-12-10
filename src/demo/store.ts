/*
 * Per-browser demo store (D5). Owner: Ines. Contract: ./store-contract.ts.
 *
 * - Fictional data only, kept on this device in IndexedDB. No backend writes, no network.
 * - One database per browser profile (default name "rowan-demo"), one object store "kv",
 *   one record under key "state": { schema, state }. Each browser context has its own
 *   IndexedDB, so two visitors (or two Playwright contexts) never see each other's demo.
 * - All reads and writes go through one promise queue, so rapid double taps run in order
 *   and the idempotency rules in src/domain/handoff.ts see the result of the previous tap.
 * - The business rules (D25 draft privacy, idempotency by id) live in the pure transitions
 *   in src/domain/handoff.ts. This file only adds ids, the clock, persistence and listeners.
 *
 * The demo role is persisted, but it is a VIEW ONLY: it picks which demo screen to show.
 * It is NOT authorization, is never sent to a server and never unlocks /app/* or /agents.
 */
import {
  applyAddFollowUp,
  applyCompleteFollowUp,
  applyCoachReply,
  applyFlagForCall,
  applySaveDraft,
  applyDiscard,
  applyShare,
  type Transition,
} from "../domain/handoff.ts";
import { createDefaultPrefs, createInitialState } from "./seed.ts";
import type {
  DemoPrefs,
  DemoRole,
  DemoState,
  DemoStore,
  UpsertableCollection,
  UpsertableCollections,
} from "./store-contract.ts";

/** IndexedDB schema version (object stores). Bump only with an upgrade step. */
const DB_VERSION = 1;
/**
 * Shape version of the stored blob. 1 = Wave 1, 2 = Wave 2 (adds the collections in
 * WAVE2_KEYS and `prefs`). Older known schemas are migrated in place; unknown ones reseed.
 */
const STATE_SCHEMA = 2;
const WAVE2_KEYS = [
  "weighIns",
  "foodEntries",
  "payments",
  "attendance",
  "notifications",
  "reminders",
  "challengeCheckins",
  "checkinSubmissions",
  "routines",
  "setEntries",
  "challengeEnrollments",
  "rewards",
  "packages",
] as const satisfies readonly UpsertableCollection[];
const OBJECT_STORE = "kv";
const STATE_KEY = "state";
const DEFAULT_DB_NAME = "rowan-demo";

interface StoredRecord {
  schema: number;
  state: DemoState;
}

function nowUtc(): string {
  return new Date().toISOString();
}

function newId(): string {
  return crypto.randomUUID();
}

function isDemoState(x: unknown): x is DemoState {
  if (!x || typeof x !== "object") return false;
  const s = x as Record<string, unknown>;
  return (
    typeof s.version === "number" &&
    (s.role === "client" || s.role === "coach") &&
    ["items", "coachActions", "followUps", "workoutLogs", "checkinAnswers", "messages"].every((k) =>
      Array.isArray(s[k]),
    )
  );
}

/**
 * Bring a stored Wave 1 (or partially Wave 2) state up to the current shape. Existing
 * records are kept as they are; only missing Wave 2 keys are filled, from a fresh seed
 * (fictional samples) and default prefs. Returns null if nothing needed changing.
 */
function migrate(s: DemoState): DemoState | null {
  const raw = s as unknown as Record<string, unknown>;
  const missing = WAVE2_KEYS.filter((k) => !Array.isArray(raw[k]));
  const p = raw.prefs as Partial<DemoPrefs> | undefined;
  const prefsOk =
    !!p &&
    typeof p === "object" &&
    typeof p.weighInsEnabled === "boolean" &&
    typeof p.tz === "string" &&
    !!p.quietHours &&
    typeof p.quietHours.start === "string" &&
    typeof p.quietHours.end === "string";
  if (missing.length === 0 && prefsOk) return null;
  const seed = createInitialState();
  const next: DemoState = { ...s };
  for (const k of missing) (next as unknown as Record<string, unknown>)[k] = seed[k];
  if (!prefsOk) {
    const d = createDefaultPrefs();
    const old = p && typeof p === "object" ? p : {};
    next.prefs = {
      weighInsEnabled: typeof old.weighInsEnabled === "boolean" ? old.weighInsEnabled : d.weighInsEnabled,
      tz: typeof old.tz === "string" ? old.tz : d.tz,
      quietHours: { ...d.quietHours, ...(old.quietHours && typeof old.quietHours === "object" ? old.quietHours : {}) },
    };
  }
  return next;
}

/* ---------- Minimal IndexedDB wrapper ---------- */

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB request failed"));
  });
}

function openDb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const open = indexedDB.open(name, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(OBJECT_STORE)) db.createObjectStore(OBJECT_STORE);
    };
    open.onsuccess = () => {
      const db = open.result;
      // Let a newer version of the app upgrade the schema in another tab.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    open.onerror = () => reject(open.error ?? new Error("IndexedDB open failed"));
    open.onblocked = () => reject(new Error("IndexedDB open blocked by another tab"));
  });
}

interface Persistence {
  read(): Promise<unknown>;
  write(record: StoredRecord): Promise<void>;
}

function idbPersistence(name: string): Persistence {
  let dbPromise: Promise<IDBDatabase> | null = null;
  const db = () => {
    dbPromise ??= openDb(name).catch((e: unknown) => {
      dbPromise = null; // allow a later retry
      throw e;
    });
    return dbPromise;
  };
  return {
    async read() {
      const tx = (await db()).transaction(OBJECT_STORE, "readonly");
      return req(tx.objectStore(OBJECT_STORE).get(STATE_KEY));
    },
    async write(record) {
      const tx = (await db()).transaction(OBJECT_STORE, "readwrite");
      tx.objectStore(OBJECT_STORE).put(record, STATE_KEY);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
        tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
      });
    },
  };
}

/* ---------- Store ---------- */

export function createDemoStore(opts?: { dbName?: string }): DemoStore {
  const persistence = idbPersistence(opts?.dbName ?? DEFAULT_DB_NAME);
  const listeners = new Set<(state: DemoState) => void>();
  let current: DemoState | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  /** Run `task` after every earlier task settles. A failed task never blocks later ones. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  }

  function notify(state: DemoState): void {
    for (const l of [...listeners]) {
      try {
        l(state);
      } catch {
        // A broken view must not break the store or other views.
      }
    }
  }

  async function commit(next: DemoState): Promise<void> {
    await persistence.write({ schema: STATE_SCHEMA, state: next });
    current = next; // only after the write succeeds, so memory never runs ahead of disk
    notify(next);
  }

  /** Must only run inside the queue. */
  async function ensureLoaded(): Promise<DemoState> {
    if (current) return current;
    const stored = await persistence.read();
    if (stored && typeof stored === "object") {
      const rec = stored as Partial<StoredRecord>;
      if (typeof rec.schema === "number" && rec.schema >= 1 && rec.schema <= STATE_SCHEMA && isDemoState(rec.state)) {
        const migrated = migrate(rec.state);
        if (migrated || rec.schema !== STATE_SCHEMA) {
          // Persist the upgrade once, so disk and memory agree. Existing records survive.
          const next = migrated ?? rec.state;
          await persistence.write({ schema: STATE_SCHEMA, state: next });
          current = next;
        } else {
          current = rec.state;
        }
        return current;
      }
    }
    // First run, or an unreadable/unknown blob: seed. Demo data is fictional and disposable.
    const seeded = createInitialState();
    await persistence.write({ schema: STATE_SCHEMA, state: seeded });
    current = seeded;
    return current;
  }

  function mutate<T>(fn: (s: DemoState) => Transition<T>): Promise<T> {
    return enqueue(async () => {
      const t = fn(await ensureLoaded());
      if (t.changed) await commit(t.state);
      return t.result;
    });
  }

  return {
    load: () => enqueue(ensureLoaded),

    // VIEW ONLY. Not an auth role (see the header and store-contract.ts).
    getRole: () => current?.role ?? "client",

    setRole: (role: DemoRole) =>
      mutate((s) => ({ state: { ...s, role }, result: undefined, changed: s.role !== role })),

    saveDraft: (item) => mutate((s) => applySaveDraft(s, item)),

    shareItem: (id, mode) => mutate((s) => applyShare(s, id, mode, nowUtc())),
    discardDraft: (id) => mutate((s) => applyDiscard(s, id)),

    coachReply: (itemId, text, actionId) =>
      mutate((s) => applyCoachReply(s, itemId, text, actionId ?? newId(), nowUtc())),

    flagForCall: (itemId, note) => mutate((s) => applyFlagForCall(s, itemId, note, newId(), nowUtc())),

    addFollowUp: (followUp) => mutate((s) => applyAddFollowUp(s, followUp, newId(), nowUtc())),

    completeFollowUp: (id) => mutate((s) => applyCompleteFollowUp(s, id, nowUtc())),

    upsert: <C extends UpsertableCollection>(collection: C, record: UpsertableCollections[C]) =>
      mutate((s) => {
        const list = s[collection] as UpsertableCollections[C][];
        const idx = list.findIndex((r) => r.id === record.id);
        const next = idx === -1 ? [...list, record] : list.map((r, i) => (i === idx ? record : r));
        return { state: { ...s, [collection]: next }, result: record, changed: true };
      }),

    remove: (collection, id) =>
      mutate((s) => {
        const list = s[collection] as { id: string }[];
        const next = list.filter((r) => r.id !== id);
        const changed = next.length !== list.length;
        return { state: changed ? { ...s, [collection]: next } : s, result: changed, changed };
      }),

    setPrefs: (patch) =>
      mutate((s) => {
        const prefs: DemoPrefs = {
          ...s.prefs,
          ...(patch.weighInsEnabled !== undefined ? { weighInsEnabled: patch.weighInsEnabled } : {}),
          ...(patch.tz !== undefined ? { tz: patch.tz } : {}),
          quietHours: {
            start: patch.quietHours?.start ?? s.prefs.quietHours.start,
            end: patch.quietHours?.end ?? s.prefs.quietHours.end,
          },
        };
        return { state: { ...s, prefs }, result: prefs, changed: true };
      }),

    reset: () =>
      enqueue(async () => {
        const prev = await ensureLoaded();
        const seed = createInitialState();
        const next: DemoState = { ...seed, version: Math.max(prev.version, seed.version) + 1 };
        await commit(next);
        return next;
      }),

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The app-wide demo store. Opens IndexedDB lazily, on first use. */
export const demoStore: DemoStore = createDemoStore({ dbName: DEFAULT_DB_NAME });
