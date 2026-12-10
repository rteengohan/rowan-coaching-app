/*
 * Fictional seed week for the public demo (Step 12, Wave 1, owner: Dalia).
 *
 * Fictional data only: "Juniper Vale" is an invented client and "Coach Rowan" is the
 * product persona. No real person, no email addresses, no real media.
 * Check-in questions are NOT here: they come only from content/checkin-questions.json.
 * Scope: general fitness and habit support. No medical, diagnostic or dietetic content.
 */
import type {
  Challenge,
  Goal,
  IanaZone,
  IsoDate,
  IsoUtc,
  Meeting,
  Message,
  Uuid,
  Workout,
  WorkoutLog,
} from "../domain/types.ts";
import type { DemoState } from "./store-contract.ts";

export interface SeedWeek {
  client: { id: Uuid; name: string; tz: IanaZone };
  coach: { name: string };
  workout: Workout;
  goals: Goal[];
  challenge: Challenge;
  nextCall: Meeting;
  checkinQuestions?: never;
}

export const DEMO_CLIENT_ID: Uuid = "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a01";

const CLIENT_TZ: IanaZone = "America/New_York";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar date (YYYY-MM-DD) of an instant, as seen in the client's zone. */
function localDate(d: Date, tz: IanaZone): IsoDate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function iso(d: Date): IsoUtc {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function daysFrom(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

/** Builds the fictional week relative to "now", so the demo always looks current. */
function buildSeedWeek(now: Date): SeedWeek {
  const today = localDate(now, CLIENT_TZ);

  // Next call: three days from now at 23:00 UTC (6:00 PM Eastern in winter, 7:00 PM in summer).
  const callDay = daysFrom(now, 3);
  callDay.setUTCHours(23, 0, 0, 0);

  const weekStart = localDate(daysFrom(now, -3), CLIENT_TZ);
  const weekEnd = localDate(daysFrom(now, 3), CLIENT_TZ);

  return {
    client: { id: DEMO_CLIENT_ID, name: "Juniper Vale", tz: CLIENT_TZ },
    coach: { name: "Coach Rowan" },
    workout: {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1b01",
      clientId: DEMO_CLIENT_ID,
      title: "Full-body strength, steady pace",
      scheduledFor: today,
      exercises: [
        {
          id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1c01",
          name: "Goblet squat",
          sets: 3,
          reps: "8-10",
          load: "12 kg",
          effort: "RPE 6",
          notes: "A great one to film. Coach Rowan can look at your squat with you.",
        },
        {
          id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1c02",
          name: "Push-up (hands on a bench)",
          sets: 3,
          reps: "6-8",
          load: "bodyweight",
          effort: "RPE 6",
        },
        {
          id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1c03",
          name: "One-arm dumbbell row",
          sets: 3,
          reps: "10 each side",
          load: "10 kg",
          effort: "RPE 6",
        },
        {
          id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1c04",
          name: "Glute bridge",
          sets: 2,
          reps: "12",
          load: "bodyweight",
        },
        {
          id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1c05",
          name: "Front plank",
          sets: 2,
          reps: "30 s",
          load: "bodyweight",
          notes: "Stop while it still feels strong.",
        },
      ],
    },
    goals: [
      {
        id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1d01",
        clientId: DEMO_CLIENT_ID,
        title: "Strength train three times a week",
        status: "active",
        createdAt: iso(daysFrom(now, -28)),
      },
      {
        id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1d02",
        clientId: DEMO_CLIENT_ID,
        title: "Feel steady on a bodyweight squat with good depth",
        targetDate: localDate(daysFrom(now, 42), CLIENT_TZ),
        status: "active",
        createdAt: iso(daysFrom(now, -28)),
      },
      {
        id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1d03",
        clientId: DEMO_CLIENT_ID,
        title: "Take a 20-minute walk after lunch on workdays",
        status: "active",
        createdAt: iso(daysFrom(now, -14)),
      },
    ],
    // types.ts has no numeric progress field, so progress lives in the description (see hand-off).
    challenge: {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1e01",
      title: "Five active days this week",
      description: "Any movement you enjoy counts. Progress: 3 of 5 days done.",
      startDate: weekStart,
      endDate: weekEnd,
      clientId: DEMO_CLIENT_ID,
    },
    nextCall: {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1f01",
      kind: "private",
      clientId: DEMO_CLIENT_ID,
      title: "Weekly call with Coach Rowan",
      startUtc: iso(callDay),
      durationMinutes: 30,
      tz: CLIENT_TZ,
      status: "scheduled",
    },
  };
}

/** Static fictional week, built when this module loads. Use createInitialState() for reset-safe dates. */
export const seedWeek: SeedWeek = buildSeedWeek(new Date());

/**
 * A fresh demo state: client view, version 1, no capture items, no coach actions and no
 * follow-ups, so the weekly handoff starts from nothing. Dates are computed at call time.
 */
export function createInitialState(): DemoState {
  const now = new Date();
  const week = buildSeedWeek(now);

  const workoutLogs: WorkoutLog[] = [
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f2001",
      clientId: DEMO_CLIENT_ID,
      workoutId: week.workout.id,
      completedSets: 3,
      notes: "Felt good. Squats were a little wobbly on the last set.",
      loggedAt: iso(daysFrom(now, -2)),
    },
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f2002",
      clientId: DEMO_CLIENT_ID,
      workoutId: week.workout.id,
      completedSets: 2,
      notes: "Short on time, so I did the quick version.",
      loggedAt: iso(daysFrom(now, -4)),
    },
  ];

  const messages: Message[] = [
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f3001",
      clientId: DEMO_CLIENT_ID,
      from: "coach",
      text: "Welcome back, Juniper. Nice work this week. If something about a lift feels off, tap Ask Rowan and we will look at it together.",
      sentAt: iso(daysFrom(now, -1)),
    },
  ];

  return {
    version: 1,
    role: "client",
    items: [],
    coachActions: [],
    followUps: [],
    workoutLogs,
    checkinAnswers: [],
    messages,
  };
}
