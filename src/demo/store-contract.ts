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
  AppNotification,
  Attendance,
  CaptureItem,
  ChallengeCheckin,
  CheckinAnswer,
  CheckinSubmission,
  CoachAction,
  FollowUp,
  FoodEntry,
  IanaZone,
  Message,
  PaymentRecord,
  Reminder,
  ShareMode,
  Uuid,
  WeighIn,
  WorkoutLog,
  ChallengeEnrollment,
  RewardGrant,
  Routine,
  SessionPackage,
  SetEntry,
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
  /* Wave 2 additions. A stored Wave 1 state is migrated in place (missing keys defaulted). */
  weighIns: WeighIn[];
  foodEntries: FoodEntry[];
  payments: PaymentRecord[];
  attendance: Attendance[];
  notifications: AppNotification[];
  reminders: Reminder[];
  challengeCheckins: ChallengeCheckin[];
  checkinSubmissions: CheckinSubmission[];
  /* Coaching workflows (prototype). Migrated in place like the Wave 2 keys. */
  routines: Routine[];
  setEntries: SetEntry[];
  challengeEnrollments: ChallengeEnrollment[];
  rewards: RewardGrant[];
  packages: SessionPackage[];
  prefs: DemoPrefs;
}

/** Per-device demo preferences (Wave 2). */
export interface DemoPrefs {
  /** Weigh-ins are opt-in (off by default). */
  weighInsEnabled: boolean;
  /** The demo client's IANA zone (D20). */
  tz: IanaZone;
  /** Local "HH:MM" window in which reminders are deferred, default 21:00–07:00. */
  quietHours: { start: string; end: string };
}

/** `setPrefs` patch: any top-level field; `quietHours` may be partial and is merged. */
export type DemoPrefsPatch = Partial<Omit<DemoPrefs, "quietHours">> & {
  quietHours?: Partial<DemoPrefs["quietHours"]>;
};

/** Records that can be stored with the generic, id-keyed upsert. */
export interface UpsertableCollections {
  workoutLogs: WorkoutLog;
  checkinAnswers: CheckinAnswer;
  messages: Message;
  weighIns: WeighIn;
  foodEntries: FoodEntry;
  payments: PaymentRecord;
  attendance: Attendance;
  notifications: AppNotification;
  reminders: Reminder;
  challengeCheckins: ChallengeCheckin;
  checkinSubmissions: CheckinSubmission;
  routines: Routine;
  setEntries: SetEntry;
  challengeEnrollments: ChallengeEnrollment;
  rewards: RewardGrant;
  packages: SessionPackage;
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

  /** Delete a private draft (and nothing else). Rejects for shared items. Unknown ids are a no-op. */
  discardDraft(id: Uuid): Promise<void>;

  /** Coach replies to a shared item. Rejects for drafts or unknown ids. */
  coachReply(itemId: Uuid, text: string, actionId?: Uuid): Promise<CoachAction>;

  /** Coach flags a shared item for the next call agenda. Idempotent per item. */
  flagForCall(itemId: Uuid, note?: string): Promise<CoachAction>;

  /** Add a follow-up. Idempotent when the caller supplies the same `id`. */
  addFollowUp(followUp: Omit<FollowUp, "id" | "status" | "createdAt" | "completedAt"> & { id?: Uuid }): Promise<FollowUp>;

  /** Mark a follow-up done. Completing twice is a no-op. */
  completeFollowUp(id: Uuid): Promise<FollowUp>;

  /** Generic id-keyed upsert for every collection in `UpsertableCollections`. Same id = update. */
  upsert<C extends UpsertableCollection>(collection: C, record: UpsertableCollections[C]): Promise<UpsertableCollections[C]>;

  /**
   * Remove a record by id from an upsertable collection. Resolves true if something was
   * removed; removing an unknown or already-removed id is a no-op (false, no notify).
   */
  remove(collection: UpsertableCollection, id: Uuid): Promise<boolean>;

  /** Merge a patch into `prefs`, persist and notify. Resolves the new prefs. */
  setPrefs(patch: DemoPrefsPatch): Promise<DemoPrefs>;

  /** Restore the fictional seed and bump `version`. */
  reset(): Promise<DemoState>;

  /** Called after every change (including reset and role switch) with the new state. */
  subscribe(listener: (state: DemoState) => void): Unsubscribe;
}
