/*
 * Shared domain models (Wave 0, owner: Ines).
 *
 * Conventions:
 * - Every id is a UUID string. Capture items get theirs on the client at capture time (D7),
 *   so a retried share or upload upserts the same row instead of creating a duplicate.
 * - Instants are ISO 8601 UTC strings (`...Z`). Meetings also carry an IANA zone (D20).
 * - Unknown numeric values are `null`, never 0 (D10, D28).
 * - Demo data is fictional only (D5). These types carry no authorization meaning.
 */

export type Uuid = string;
/** ISO 8601 instant in UTC, for example "2026-12-10T15:00:00Z". */
export type IsoUtc = string;
/** Calendar date without time, "YYYY-MM-DD". */
export type IsoDate = string;
/** IANA time zone, for example "America/New_York". */
export type IanaZone = string;

export type StatusLabel =
  | "Live"
  | "Sandbox/Test"
  | "Needs account"
  | "Needs device test"
  | "Needs owner approval";

/* ---------- Weekly handoff ---------- */

export type CaptureKind = "video" | "photo" | "voice" | "text";
export type CaptureStatus = "draft" | "shared";
export type ShareMode = "send_now" | "save_for_call";

/**
 * A client's capture. While `status` is "draft" it is private to the client, even from
 * the coach (D25). It becomes visible to the assigned coach only once deliberately shared.
 */
export interface CaptureItem {
  /** Client-generated UUID (D7): DB primary key and part of the storage path. */
  id: Uuid;
  clientId: Uuid;
  kind: CaptureKind;
  note?: string;
  /**
   * Opaque reference to the media object (demo: a local blob key or bundled sample;
   * real: the storage path `{owner uid}/{item uuid}/{file}`). Never a signed URL.
   */
  mediaRef?: string;
  status: CaptureStatus;
  /** Set when shared. */
  shareMode?: ShareMode;
  createdAt: IsoUtc;
  sharedAt?: IsoUtc;
  /** What the question is about: an exercise and set, or a food entry. Shown to the coach and on the agenda. */
  context?: CaptureContext;
}

/* ---- Coaching workflows (working-branch prototype, fictional on-device data) ---- */

/** kg is read for earlier saved entries. New training loads are entered in lb. */
export type LoadUnit = "kg" | "lb" | "bodyweight";

export interface RoutineExercise {
  id: Uuid;
  name: string;
  sets: number;
  reps: string;
  /** Prescribed load; null for bodyweight or "choose your load". */
  load: number | null;
  unit: LoadUnit;
  cue?: string;
  explanation?: string;
  /** "sample": show the bundled, honestly labelled sample demonstration. */
  demo?: "sample";
}

export interface Routine {
  id: Uuid;
  title: string;
  /** The one client this routine is assigned to, or null (not assigned yet). */
  assignedTo: Uuid | null;
  exercises: RoutineExercise[];
  updatedAt: IsoUtc;
}

/** One ACTUAL set as performed (never the prescription). Id: day:client:routine:exercise:set. */
export interface SetEntry {
  id: string;
  clientId: Uuid;
  routineId: Uuid;
  exerciseId: Uuid;
  setIndex: number;
  day: IsoDate;
  reps: number;
  load: number | null;
  unit: LoadUnit;
  loggedAt: IsoUtc;
  correctedAt?: IsoUtc;
}

export interface FoodShareContext {
  description: string;
  /** Present only when the client chose to include their numbers. */
  numbers?: { targetKcal: number | null; loggedKcal: number; unknownEntries: number; estimatedEntries?: number; remainingKcal: number | null };
}

export interface CaptureContext {
  routineId?: Uuid;
  exerciseId?: Uuid;
  exerciseName?: string;
  /** 1-based set number. */
  setNumber?: number;
  food?: FoodShareContext;
}

export interface ChallengeEnrollment {
  id: string;
  clientId: Uuid;
  challengeId: Uuid;
  /** Shown on the optional leaderboard instead of a name. */
  alias: string;
  leaderboard: boolean;
  joinedAt: IsoUtc;
}

export interface RewardGrant {
  /** One per client and challenge, so a reward is earned once. */
  id: string;
  clientId: Uuid;
  challengeId: Uuid;
  reward: string;
  earnedAt: IsoUtc;
}

export interface SessionPackage {
  id: Uuid;
  clientId: Uuid;
  name: string;
  sessionsTotal: number;
  used: Array<{ id: string; day: IsoDate; note?: string }>;
}

export type CoachActionKind = "reply" | "flag_for_call" | "follow_up";

export interface CoachAction {
  id: Uuid;
  itemId: Uuid;
  kind: CoachActionKind;
  text: string;
  createdAt: IsoUtc;
}

export type FollowUpStatus = "open" | "done";

export interface FollowUp {
  id: Uuid;
  clientId: Uuid;
  /** The capture item or meeting this follow-up came from, if any. */
  itemId?: Uuid;
  meetingId?: Uuid;
  text: string;
  /** Who is expected to act. */
  owner: "client" | "coach";
  status: FollowUpStatus;
  createdAt: IsoUtc;
  completedAt?: IsoUtc;
}

/* ---------- Training ---------- */

export interface Exercise {
  id: Uuid;
  name: string;
  sets: number;
  reps: string; // "8-10", "AMRAP", "30 s"
  load?: string; // "45 lb", "bodyweight"
  effort?: string; // "RPE 7"
  notes?: string;
}

export interface Workout {
  id: Uuid;
  clientId: Uuid;
  title: string;
  scheduledFor: IsoDate;
  exercises: Exercise[];
}

export interface WorkoutLog {
  id: Uuid;
  clientId: Uuid;
  workoutId: Uuid;
  exerciseId?: Uuid;
  completedSets?: number;
  notes?: string;
  loggedAt: IsoUtc;
}

/* ---------- Accountability ---------- */

export interface Goal {
  id: Uuid;
  clientId: Uuid;
  title: string;
  targetDate?: IsoDate;
  status: "active" | "achieved" | "paused";
  createdAt: IsoUtc;
}

export interface Challenge {
  id: Uuid;
  title: string;
  description?: string;
  startDate: IsoDate;
  endDate: IsoDate;
  /** Group-level challenge; membership never exposes other members' entries. */
  groupId?: Uuid;
  clientId?: Uuid;
}

/** One day's tick on a challenge (Wave 2). Idempotent per (challengeId, day) by convention. */
export interface ChallengeCheckin {
  id: Uuid;
  challengeId: Uuid;
  /** The client's local calendar day, "YYYY-MM-DD". */
  day: IsoDate;
  done: boolean;
  clientId?: Uuid;
}

/** Optional feature: weigh-ins are opt-in per client. */
export interface WeighIn {
  id: Uuid;
  clientId: Uuid;
  value: number;
  unit: "kg" | "lb";
  measuredAt: IsoUtc;
  note?: string;
}

export interface CheckinQuestion {
  id: string; // stable key from content/checkin-questions.json
  prompt: string;
  kind: "text" | "scale" | "choice";
  options?: string[];
}

export interface CheckinAnswer {
  id: Uuid;
  clientId: Uuid;
  questionId: string;
  /** The week this answer belongs to (Monday, client's local date). */
  weekOf: IsoDate;
  answer: string;
  answeredAt: IsoUtc;
}

/** A whole weekly check-in submitted at once (Wave 2). Question ids come from content/checkin-questions.json. */
export interface CheckinSubmission {
  id: Uuid;
  /** Monday of the week, client's local date. */
  weekOf: IsoDate;
  answers: { questionId: string; text: string }[];
  submittedAt: IsoUtc;
  clientId?: Uuid;
}

/* ---------- Food (Wave 2) ---------- */

export type PortionUnit = "g" | "ml" | "serving";

/** Nutrient values for the logged portion. Unknown is `null`, never 0 (D10, D28). */
export interface FoodNutrients {
  energyKcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export interface FoodEntry {
  id: Uuid;
  clientId: Uuid;
  loggedAt: IsoUtc;
  /** "off" = Open Food Facts lookup, "manual" = typed by the client. */
  source: "off" | "manual";
  barcode?: string;
  productName: string;
  portion: { amount: number; unit: PortionUnit };
  nutrients: FoodNutrients;
  /** True when any value is estimated or scaled from incomplete data. */
  isEstimate: boolean;
  note?: string;
}

/* ---------- Messaging and calls ---------- */

export interface Message {
  id: Uuid;
  /** The client thread this message belongs to. */
  clientId: Uuid;
  from: "client" | "coach";
  text: string;
  itemId?: Uuid;
  sentAt: IsoUtc;
  readAt?: IsoUtc;
}

export interface Meeting {
  id: Uuid;
  kind: "private" | "group";
  clientId?: Uuid;
  groupId?: Uuid;
  title: string;
  /** Start instant in UTC (D20). */
  startUtc: IsoUtc;
  durationMinutes: number;
  /** IANA zone the meeting was scheduled in; display always names the zone (D20). */
  tz: IanaZone;
  status: "scheduled" | "confirmed" | "change_requested" | "canceled" | "completed";
  /** Coach-configured fallback link (D15). */
  joinUrl?: string;
  recap?: string;
}

export interface Attendance {
  id: Uuid;
  meetingId: Uuid;
  clientId: Uuid;
  status: "attended" | "missed" | "excused";
  recordedAt: IsoUtc;
}

/* ---------- Plans and payments ---------- */

export interface Plan {
  id: string; // "individual" | "group" | future plans
  name: string;
  /** Price in minor units (cents). Single config source (D19). */
  priceMonthlyCents: number;
  currency: "USD";
  callsPerMonth?: number;
}

export type PaymentMethod = "card" | "zelle";
export type PaymentStatus = "pending" | "reported" | "verified" | "paid" | "failed";

export interface PaymentRecord {
  id: Uuid;
  clientId: Uuid;
  planId: string;
  /** "YYYY-MM": the month this payment covers (Wave 2 name). */
  periodMonth: string;
  /** @deprecated Wave 0 name for `periodMonth`. Optional; new code uses `periodMonth`. */
  billingMonth?: string;
  amountCents: number;
  currency: "USD";
  method: PaymentMethod;
  /**
   * card: pending → paid | failed (paid only via a verified webhook, D11).
   * zelle: reported (by client) → verified (by coach) (D12).
   */
  status: PaymentStatus;
  createdAt: IsoUtc;
  updatedAt: IsoUtc;
  /** zelle: when the client said "I paid". */
  reportedAt?: IsoUtc;
  /** zelle: when the coach verified it; card: when the verified webhook confirmed it. */
  verifiedAt?: IsoUtc;
  /** Free-text reference (Zelle memo, Stripe test id). Demo samples say "sample". Never a real account number. */
  reference?: string;
}

/* ---------- Reminders and notifications ---------- */

export type ReminderKind =
  | "checkin"
  | "meeting"
  | "next_action"
  | "payment_due"
  | "payment_late"
  | "workout"
  | "weigh_in";

/**
 * A client's recurring reminder setting (Wave 2). Delivery is planned from this in local
 * time (D20) and deferred out of quiet hours; each send is a `ReminderDelivery`.
 */
export interface Reminder {
  id: Uuid;
  kind: ReminderKind;
  /** Local wall-clock time "HH:MM" (24 h) in `tz`. */
  localTime: string;
  tz: IanaZone;
  /** Days of week, 0 = Sunday … 6 = Saturday (same as Date#getDay). */
  days: number[];
  enabled: boolean;
}

/** One planned or attempted send (Wave 0 shape, formerly named `Reminder`). */
export interface ReminderDelivery {
  id: Uuid;
  recipientId: Uuid;
  kind: ReminderKind;
  subjectId: Uuid | string;
  /** Dedupe slot; unique (recipient, kind, subject, dueSlot) (D14). */
  dueSlot: string;
  dueUtc: IsoUtc;
  channel: "in_app" | "email";
  state: "scheduled" | "sent" | "skipped_complete" | "deferred_quiet_hours" | "failed";
}

export type NotificationKind = "welcome" | "reminder" | "coach_reply" | "payment" | "meeting" | "system";

export interface AppNotification {
  id: Uuid;
  kind: NotificationKind;
  /** Optional in the per-device demo (one fictional recipient); required server-side. */
  recipientId?: Uuid;
  title: string;
  body: string;
  read: boolean;
  /** In-app route to open, for example "/app/inbox". */
  href?: string;
  createdAt: IsoUtc;
  readAt?: IsoUtc;
}
