// IndexedDB outbox, keyed by item UUID.
//
// Wave 1 status: the demo store is already local, so nothing calls this yet.
// In Wave 2 the real Supabase upload path enqueues here, then flush(send) runs on app open,
// on the window 'online' event and on the user's Retry tap. Background Sync is NOT used.
// The server must upsert by the same UUID, so a lost response followed by a retry is still one item.
//
// Rules:
//  - enqueue is idempotent: the same id never creates a second record.
//  - flush sends oldest first, deletes a record only after send() resolves, and keeps it on failure
//    with attempts + 1, lastError and a backoff timestamp (nextAttemptAt).
//  - A failed op does not block the ones behind it.
//  - One flush at a time per page (concurrent callers share the running flush), plus an in-flight
//    id set, plus a Web Lock across tabs where the browser has one.
//  - Payloads must be structured-cloneable (Blob is fine).

export interface OutboxInput {
  id: string;
  kind: string;
  payload: unknown;
}

export interface OutboxOp extends OutboxInput {
  seq: number;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: number;
}

export interface FlushResult {
  sent: string[];
  failed: string[];
  skipped: string[];
}

export interface FlushOptions {
  now?: () => number;
}

const DB_NAME = "rowan-outbox";
const STORE = "ops";
const BASE_DELAY_MS = 5_000;
const MAX_DELAY_MS = 15 * 60_000;

export function backoffMs(attempts: number): number {
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1));
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: "id" });
      store.createIndex("seq", "seq", { unique: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openDb();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

/** Adds an op. Returns true if it was added, false if that id was already queued. */
export async function enqueue(op: OutboxInput): Promise<boolean> {
  if (!op.id) throw new Error("outbox: id is required");
  return withDb(async (db) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const existing = await wrap(store.get(op.id));
    if (existing) {
      await done(tx);
      return false;
    }
    const last = await wrap(store.index("seq").openCursor(null, "prev"));
    const seq = last ? (last.value as OutboxOp).seq + 1 : 1;
    const record: OutboxOp = {
      id: op.id,
      kind: op.kind,
      payload: op.payload,
      seq,
      createdAt: Date.now(),
      attempts: 0,
      lastError: null,
      nextAttemptAt: 0,
    };
    store.add(record);
    await done(tx);
    return true;
  });
}

/** Everything still waiting, oldest first. */
export async function pending(): Promise<OutboxOp[]> {
  return withDb(async (db) => {
    const tx = db.transaction(STORE, "readonly");
    const all = (await wrap(tx.objectStore(STORE).index("seq").getAll())) as OutboxOp[];
    await done(tx);
    return all;
  });
}

async function getOp(id: string): Promise<OutboxOp | undefined> {
  return withDb(async (db) => {
    const tx = db.transaction(STORE, "readonly");
    const rec = (await wrap(tx.objectStore(STORE).get(id))) as OutboxOp | undefined;
    await done(tx);
    return rec;
  });
}

async function removeOp(id: string): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    await done(tx);
  });
}

async function markFailed(id: string, error: unknown, now: number): Promise<void> {
  await withDb(async (db) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const rec = (await wrap(store.get(id))) as OutboxOp | undefined;
    if (rec) {
      const attempts = rec.attempts + 1;
      store.put({
        ...rec,
        attempts,
        lastError: error instanceof Error ? error.message : String(error),
        nextAttemptAt: now + backoffMs(attempts),
      });
    }
    await done(tx);
  });
}

const inFlight = new Set<string>();
let running: Promise<FlushResult> | null = null;

async function runFlush(send: (op: OutboxOp) => Promise<void>, now: () => number): Promise<FlushResult> {
  const result: FlushResult = { sent: [], failed: [], skipped: [] };
  for (const listed of await pending()) {
    if (inFlight.has(listed.id)) {
      result.skipped.push(listed.id);
      continue;
    }
    inFlight.add(listed.id);
    try {
      const op = await getOp(listed.id); // re-read: it may have been sent since the list was taken
      if (!op) continue;
      if (op.nextAttemptAt > now()) {
        result.skipped.push(op.id);
        continue;
      }
      try {
        await send(op);
      } catch (err) {
        await markFailed(op.id, err, now());
        result.failed.push(op.id);
        continue;
      }
      await removeOp(op.id);
      result.sent.push(op.id);
    } finally {
      inFlight.delete(listed.id);
    }
  }
  return result;
}

/**
 * Sends due ops in order. send() must resolve only when the server has confirmed the item.
 * Concurrent calls share one run, so an id is never in flight twice.
 */
export function flush(send: (op: OutboxOp) => Promise<void>, opts: FlushOptions = {}): Promise<FlushResult> {
  if (running) return running;
  const now = opts.now ?? Date.now;
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  const job = locks
    ? locks
        .request("rowan-outbox-flush", { ifAvailable: true }, async (lock) =>
          lock ? runFlush(send, now) : { sent: [], failed: [], skipped: [] }
        )
        .then((r) => r as FlushResult)
    : runFlush(send, now);
  running = job.finally(() => {
    running = null;
  });
  return running;
}
