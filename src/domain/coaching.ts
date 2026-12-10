/*
 * Coaching workflow rules (working-branch prototype). Pure functions over the demo state, so
 * they can be unit-tested and later reused behind a real backend.
 *
 * Isolation: every reader takes the client id explicitly and returns only that client's data.
 * Prescribed values (Routine) and actual values (SetEntry) are separate records.
 */
import type { DemoState } from "../demo/store-contract.ts";
import { pounds } from "./pounds.ts";
import type {
  CaptureContext,
  ChallengeCheckin,
  ChallengeEnrollment,
  FoodEntry,
  FoodShareContext,
  IsoDate,
  LoadUnit,
  Routine,
  RoutineExercise,
  SessionPackage,
  SetEntry,
  Uuid,
} from "./types.ts";

export class CoachingRuleError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "CoachingRuleError";
  }
}

/* ---------- routines ---------- */

/** Routines assigned to exactly this client. Unassigned or other clients' routines never appear. */
export function routinesFor(s: DemoState, clientId: Uuid): Routine[] {
  return s.routines.filter((r) => r.assignedTo === clientId);
}

export function validateRoutine(r: Routine): string[] {
  const errs: string[] = [];
  if (!r.title.trim()) errs.push("Give the routine a name.");
  if (r.exercises.length === 0) errs.push("Add at least one exercise.");
  r.exercises.forEach((e, i) => {
    const n = i + 1;
    if (!e.name.trim()) errs.push(`Exercise ${n} needs a name.`);
    if (!Number.isInteger(e.sets) || e.sets < 1 || e.sets > 10) errs.push(`Exercise ${n}: sets must be 1 to 10.`);
    if (!e.reps.trim()) errs.push(`Exercise ${n} needs reps (for example 8-10).`);
    if (e.unit === "bodyweight" ? e.load !== null : e.load !== null && (!(e.load >= 0) || e.load > 1000))
      errs.push(`Exercise ${n}: check the load.`);
  });
  return errs;
}

export function formatLoad(load: number | null, unit: LoadUnit): string {
  if (unit === "bodyweight") return "bodyweight";
  return load === null ? "your choice of load" : `${pounds(load, unit)} lb`;
}

export function prescriptionText(e: RoutineExercise): string {
  return `${e.sets} × ${e.reps} · ${formatLoad(e.load, e.unit)}`;
}

/* ---------- actual sets ---------- */

export function setEntryId(day: IsoDate, clientId: Uuid, routineId: Uuid, exerciseId: Uuid, setIndex: number): string {
  return `${day}:${clientId}:${routineId}:${exerciseId}:${setIndex}`;
}

/** Build (or correct) an actual set. Throws on impossible values; never infers a missing load. */
export function makeSetEntry(
  input: { day: IsoDate; clientId: Uuid; routineId: Uuid; exerciseId: Uuid; setIndex: number; reps: number; load: number | null; unit: LoadUnit },
  previous: SetEntry | undefined,
  now: string,
): SetEntry {
  if (!Number.isInteger(input.reps) || input.reps < 0 || input.reps > 200) throw new CoachingRuleError("bad_reps", "Enter the reps you did (0 to 200).");
  if (input.unit === "bodyweight") {
    if (input.load !== null) throw new CoachingRuleError("bad_load", "Bodyweight sets have no added load.");
  } else if (input.load === null || !(input.load >= 0) || input.load > 1000) {
    throw new CoachingRuleError("bad_load", "Enter the load you used, or choose bodyweight.");
  }
  const id = setEntryId(input.day, input.clientId, input.routineId, input.exerciseId, input.setIndex);
  return {
    id,
    ...input,
    loggedAt: previous?.loggedAt ?? now,
    ...(previous ? { correctedAt: now } : {}),
  };
}

export function entriesFor(s: DemoState, clientId: Uuid, routineId: Uuid, exerciseId: Uuid, day: IsoDate): Map<number, SetEntry> {
  const out = new Map<number, SetEntry>();
  for (const e of s.setEntries)
    if (e.clientId === clientId && e.routineId === routineId && e.exerciseId === exerciseId && e.day === day) out.set(e.setIndex, e);
  return out;
}

/** Earlier days for one exercise, newest first: [{ day, sets }]. */
export function historyFor(s: DemoState, clientId: Uuid, routineId: Uuid, exerciseId: Uuid, today: IsoDate) {
  const byDay = new Map<IsoDate, SetEntry[]>();
  for (const e of s.setEntries) {
    if (e.clientId !== clientId || e.routineId !== routineId || e.exerciseId !== exerciseId || e.day >= today) continue;
    byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, sets]) => ({ day, sets: sets.sort((a, b) => a.setIndex - b.setIndex) }));
}

export function contextLabel(c: CaptureContext | undefined): string | null {
  if (!c) return null;
  if (c.food) return "What Would Rowan Do? (food)";
  if (c.exerciseName) return c.setNumber ? `${c.exerciseName}, set ${c.setNumber}` : c.exerciseName;
  return null;
}

/* ---------- food sharing ---------- */

/**
 * The numbers a client may choose to share. Calories come only from entries with a known
 * value; entries with unknown calories are counted, never treated as zero. Remaining is null
 * without a target.
 */
export function foodNumbers(entries: FoodEntry[], targetKcal: number | null): NonNullable<FoodShareContext["numbers"]> {
  let logged = 0;
  let unknown = 0;
  for (const e of entries) {
    if (e.nutrients.energyKcal === null) unknown++;
    else logged += e.nutrients.energyKcal;
  }
  const loggedKcal = Math.round(logged);
  return {
    targetKcal,
    loggedKcal,
    unknownEntries: unknown,
    estimatedEntries: entries.filter(e => e.isEstimate && e.nutrients.energyKcal !== null).length,
    remainingKcal: targetKcal === null || unknown > 0 ? null : Math.round(targetKcal - loggedKcal),
  };
}

/* ---------- consistency challenge ---------- */

export const CHALLENGE_REWARD = "Pick the warm-up playlist for the next group session";
export const REWARD_POINTS = 5;

export function challengeDayId(clientId: Uuid, challengeId: Uuid, day: IsoDate): string {
  return `${clientId}:${challengeId}:${day}`;
}

/** A day can be credited only if it is within the challenge and not in the future (client's zone). */
export function assertCreditable(day: IsoDate, today: IsoDate, start: IsoDate, end: IsoDate): void {
  if (day > today) throw new CoachingRuleError("future_day", "Days can only be checked off once they've happened.");
  if (day < start || day > end) throw new CoachingRuleError("outside_challenge", "That day isn't part of this challenge.");
}

/** 1 point per completed day for this client, today or earlier, inside the challenge window. */
export function challengeScore(checkins: ChallengeCheckin[], clientId: Uuid, challengeId: Uuid, today: IsoDate, start: IsoDate, end: IsoDate): number {
  const days = new Set<IsoDate>();
  for (const c of checkins)
    if (c.clientId === clientId && c.challengeId === challengeId && c.done && c.day <= today && c.day >= start && c.day <= end) days.add(c.day);
  return days.size;
}

/** Leaderboard rows: alias and points only, for clients who opted in. No names, metrics or media. */
export function leaderboard(
  enrollments: ChallengeEnrollment[],
  checkins: ChallengeCheckin[],
  challengeId: Uuid,
  today: IsoDate,
  start: IsoDate,
  end: IsoDate,
): Array<{ alias: string; points: number; clientId: Uuid }> {
  return enrollments
    .filter((e) => e.challengeId === challengeId && e.leaderboard)
    .map((e) => ({ alias: e.alias, clientId: e.clientId, points: challengeScore(checkins, e.clientId, challengeId, today, start, end) }))
    .sort((a, b) => b.points - a.points || a.alias.localeCompare(b.alias));
}

/* ---------- packages ---------- */

export function packageFor(s: DemoState, clientId: Uuid): SessionPackage | undefined {
  return s.packages.find((p) => p.clientId === clientId);
}

export function packageRemaining(p: SessionPackage): number {
  return Math.max(0, p.sessionsTotal - p.used.length);
}
