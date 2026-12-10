/*
 * Fictional seed week for the public demo (Step 12, Wave 1, owner: Dalia).
 *
 * Fictional data only: "Juniper Vale" is an invented client and "Coach Rowan" is the
 * product persona. No real person, no email addresses, no real media.
 * Check-in questions are NOT here: they come only from content/checkin-questions.json.
 * Scope: general fitness and habit support. No medical, diagnostic or dietetic content.
 */
import type {
  AppNotification,
  Challenge,
  Goal,
  IanaZone,
  IsoDate,
  IsoUtc,
  Meeting,
  Message,
  PaymentRecord,
  Reminder,
  Uuid,
  Workout,
  WorkoutLog,
} from "../domain/types.ts";
import type { DemoPrefs, DemoState } from "./store-contract.ts";
import { INDIVIDUAL_MONTHLY_CENTS } from "../payments/plans.ts";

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

/** The fictional three-person pilot. Only Juniper's data is shown on the client screens. */
export const PILOT_CLIENTS: ReadonlyArray<{ id: Uuid; name: string }> = [
  { id: DEMO_CLIENT_ID, name: "Juniper Vale" },
  { id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a02", name: "Marlo Quinn" },
  { id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a03", name: "Sasha Okafor" },
];
const CHALLENGE_ID = "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1e01";
const MARLO = "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a02";
const SASHA = "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f1a03";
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
          load: "26.5 lb",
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
          load: "22 lb",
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
      id: CHALLENGE_ID,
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

/** "YYYY-MM" for the month `offset` months from the month containing `now` in `tz`. */
function monthKey(now: Date, tz: IanaZone, offset: number): string {
  const [y, m] = localDate(now, tz).split("-").map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + offset;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Wave 2 default preferences: weigh-ins off, client zone, quiet hours 21:00–07:00. */
export function createDefaultPrefs(): DemoPrefs {
  return { weighInsEnabled: false, tz: CLIENT_TZ, quietHours: { start: "21:00", end: "07:00" } };
}

/** Individual plan price (D19: USD 225 / month). Hollis's plans config is the source of truth. */
const SAMPLE_INDIVIDUAL_CENTS = INDIVIDUAL_MONTHLY_CENTS;

/** Wave 2 seed collections. Fictional samples only, labelled "sample" in `reference`. */
function buildWave2Seed(now: Date): Pick<
  DemoState,
  | "weighIns"
  | "foodEntries"
  | "payments"
  | "attendance"
  | "notifications"
  | "reminders"
  | "challengeCheckins"
  | "checkinSubmissions"
  | "routines"
  | "setEntries"
  | "challengeEnrollments"
  | "rewards"
  | "packages"
  | "prefs"
> {
  const lastMonth = monthKey(now, CLIENT_TZ, -1);
  const monthBefore = monthKey(now, CLIENT_TZ, -2);
  const payments: PaymentRecord[] = [
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f4001",
      clientId: DEMO_CLIENT_ID,
      planId: "individual",
      periodMonth: lastMonth,
      amountCents: SAMPLE_INDIVIDUAL_CENTS,
      currency: "USD",
      method: "zelle",
      status: "verified",
      createdAt: iso(daysFrom(now, -33)),
      updatedAt: iso(daysFrom(now, -31)),
      reportedAt: iso(daysFrom(now, -33)),
      verifiedAt: iso(daysFrom(now, -31)),
      reference: "Sample (fictional) Zelle payment",
    },
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f4002",
      clientId: DEMO_CLIENT_ID,
      planId: "individual",
      periodMonth: monthBefore,
      amountCents: SAMPLE_INDIVIDUAL_CENTS,
      currency: "USD",
      method: "card",
      status: "paid",
      createdAt: iso(daysFrom(now, -62)),
      updatedAt: iso(daysFrom(now, -62)),
      verifiedAt: iso(daysFrom(now, -62)),
      reference: "Sample (fictional) card payment, no real charge",
    },
  ];
  const reminders: Reminder[] = [
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f5001",
      kind: "workout",
      localTime: "07:30",
      tz: CLIENT_TZ,
      days: [1, 3, 5],
      enabled: true,
    },
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f5002",
      kind: "checkin",
      localTime: "18:00",
      tz: CLIENT_TZ,
      days: [0],
      enabled: true,
    },
  ];
  const notifications: AppNotification[] = [
    {
      id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f6001",
      kind: "welcome",
      recipientId: DEMO_CLIENT_ID,
      title: "Welcome to the sample week",
      body: "This is a fictional demo on your device only. Nothing here is sent anywhere.",
      read: false,
      createdAt: iso(daysFrom(now, -1)),
    },
  ];
  return {
    weighIns: [],
    foodEntries: [],
    payments,
    attendance: [],
    notifications,
    reminders,
    // Two other fictional pilot clients already joined the challenge (aliases and day check-offs only).
    challengeCheckins: [-1, -2].flatMap((d) =>
      [MARLO, SASHA].map((c) => ({
        id: `${c}:${CHALLENGE_ID}:${localDate(daysFrom(now, d), CLIENT_TZ)}`,
        challengeId: CHALLENGE_ID,
        day: localDate(daysFrom(now, d), CLIENT_TZ),
        done: true,
        clientId: c,
      })),
    ),
    checkinSubmissions: [],
    // A routine assigned to another pilot client: proves Juniper never sees it.
    routines: [
      {
        id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f2001",
        title: "Marlo: lower body A",
        assignedTo: MARLO,
        exercises: [{ id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f2011", name: "Split squat", sets: 3, reps: "8 each side", load: 22, unit: "lb" }],
        updatedAt: iso(daysFrom(now, -3)),
      },
    ],
    setEntries: [],
    challengeEnrollments: [
      { id: `${MARLO}:${CHALLENGE_ID}`, clientId: MARLO, challengeId: CHALLENGE_ID, alias: "Iron Otter", leaderboard: true, joinedAt: iso(daysFrom(now, -3)) },
      { id: `${SASHA}:${CHALLENGE_ID}`, clientId: SASHA, challengeId: CHALLENGE_ID, alias: "Morning Lark", leaderboard: true, joinedAt: iso(daysFrom(now, -3)) },
    ],
    rewards: [],
    packages: [
      {
        id: "6f1c2a10-3b4d-4e5f-8a6b-7c8d9e0f3001",
        clientId: DEMO_CLIENT_ID,
        name: "Eight coached sessions (sample)",
        sessionsTotal: 8,
        used: [
          { id: "s1", day: localDate(daysFrom(now, -14), CLIENT_TZ) },
          { id: "s2", day: localDate(daysFrom(now, -7), CLIENT_TZ) },
        ],
      },
    ],
    prefs: createDefaultPrefs(),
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
    ...buildWave2Seed(now),
  };
}
