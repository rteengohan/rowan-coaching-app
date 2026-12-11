/*
 * Local-only demo media store (Step 12, Juno). IndexedDB database 'rowan-demo-media'.
 * Blobs never leave the device in sample mode. Object URLs are tracked and revoked on clearMedia().
 */

import { clearMediaAcknowledgement, DEMO_MEDIA_SCOPE } from "./media-notice.ts";

export const SAMPLE_CLIP_REF = "sample:form-clip";
export const SAMPLE_CLIP_URL = "/media/sample-form-clip.webm";
export const SAMPLE_POSTER_URL = "/media/sample-form-poster.svg";

const DB_NAME = "rowan-demo-media";
const STORE = "media";
const urls = new Map<string, string>();

interface MediaRow {
  ref: string;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "ref" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open media storage"));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | null): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error ?? new Error("Media storage failed"));
      tx.onabort = () => reject(tx.error ?? new Error("Media storage aborted"));
    });
  } finally {
    db.close();
  }
}

function newRef(): string {
  return `media:${crypto.randomUUID()}`;
}

/** Stores the blob locally and returns a mediaRef. */
export async function putMedia(blob: Blob): Promise<string> {
  const ref = newRef();
  const row: MediaRow = { ref, blob };
  await run("readwrite", (s) => s.put(row));
  return ref;
}

/** Object URL for a stored blob, or the static sample URL. Null if the media is gone. */
export async function getMediaUrl(ref: string): Promise<string | null> {
  if (ref === SAMPLE_CLIP_REF) return SAMPLE_CLIP_URL;
  const existing = urls.get(ref);
  if (existing) return existing;
  const row = (await run<MediaRow | undefined>("readonly", (s) => s.get(ref) as IDBRequest<MediaRow | undefined>)) ?? null;
  if (!row) return null;
  const url = URL.createObjectURL(row.blob);
  urls.set(ref, url);
  return url;
}

/** Removes one stored item (used by retake/remove before attaching). */
export async function deleteMedia(ref: string): Promise<void> {
  if (ref === SAMPLE_CLIP_REF) return;
  const url = urls.get(ref);
  if (url) {
    URL.revokeObjectURL(url);
    urls.delete(ref);
  }
  await run("readwrite", (s) => s.delete(ref));
}

/** Clears every stored blob and revokes all object URLs. Called by the demo Reset. */
export async function clearMedia(): Promise<void> {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  await run("readwrite", (s) => s.clear());
  clearMediaAcknowledgement(DEMO_MEDIA_SCOPE);
}
