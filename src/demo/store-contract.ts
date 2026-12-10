/*
 * Contract for the per-browser demo store (D5). Owner: Ines.
 * Implementation: src/demo/store.ts (Wave 1). Seed: src/demo/seed.ts (Dalia).
 *
 * The demo store lives entirely on the device (IndexedDB), holds fictional data only,
 * and makes no backend writes.
 *
 * IMPORTANT: `DemoRole` is a demo VIEW switch, NOT authorization. It decides which demo
 * screen is shown and nothing else. It is never sent to a server, never read by a route
 * guard, and never grants access to /app/* or /agents. Real roles come only from
 * `public.profiles` under RLS (D6, D24).
 *
 * D25 still holds inside the demo: the coach view must never show a draft.
 */
import type {
  CaptureItem,
  CheckinAnswer,
  CoachAction,
  FollowUp,
  Message,
  ShareMode,
  Uuid,
  WorkoutLog,
} from "../domain/types.ts";

/** Demo-view only. Not an auth role. */
export type DemoRole = "client" | "coach";

export interface DemoState {
  /** Increases on every reset, so views can drop stale local UI state. */
  version: number;
  role: DemoRole;
  items: CaptureItem[];
  coachActions: CoachAction[];
  followUps: FollowUp[];
  workoutLogs: WorkoutLog[];
  checkinAnswers: CheckinAnswer[];
  messages: Message[];
}

/** Records that can be stored with the generic, id-keyed upsert. */
export interface UpsertableCollections {
  workoutLogs: WorkoutLog;
  checkinAnswers: CheckinAnswer;
  messages: Message;
}
export type UpsertableCollection = keyof UpsertableCollections;

export type Unsubscribe = () => void;

export interface DemoStore {
  /** Load from device storage, seeding on first run. Safe to call more than once. */
  load(): Promise<DemoState>;

  /** Demo-view only. NOT authorization (see the file header). */
  getRole(): DemoRole;
  setRole(role: DemoRole): Promise<void>;

  /**
   * Create or update a private draft. `item.id` is the client-generated UUID (D7);
   * saving the same id again updates that draft. Status is forced to "draft".
   * Rejects if the item with that id is already shared.
   */
  saveDraft(item: Omit<CaptureItem, "status" | "shareMode" | "sharedAt">): Promise<CaptureItem>;

  /**
   * Share a draft with the coach. Idempotent by id: sharing an already shared item
   * returns it unchanged (same sharedAt, same mode) and creates no second record.
   */
  shareItem(id: Uuid, mode: ShareMode): Promise<CaptureItem>;

  /** Coach replies to a shared item. Rejects for drafts or unknown ids. */
  coachReply(itemId: Uuid, text: string, actionId?: Uuid): Promise<CoachAction>;

  /** Coach flags a shared item for the next call agenda. Idempotent per item. */
  flagForCall(itemId: Uuid, note?: string): Promise<CoachAction>;

  /** Add a follow-up. Idempotent when the caller supplies the same `id`. */
  addFollowUp(followUp: Omit<FollowUp, "id" | "status" | "createdAt" | "completedAt"> & { id?: Uuid }): Promise<FollowUp>;

  /** Mark a follow-up done. Completing twice is a no-op. */
  completeFollowUp(id: Uuid): Promise<FollowUp>;

  /** Generic id-keyed upsert for logs, check-in answers and messages. */
  upsert<C extends UpsertableCollection>(collection: C, record: UpsertableCollections[C]): Promise<UpsertableCollections[C]>;

  /** Restore the fictional seed and bump `version`. */
  reset(): Promise<DemoState>;

  /** Called after every change (including reset and role switch) with the new state. */
  subscribe(listener: (state: DemoState) => void): Unsubscribe;
}
