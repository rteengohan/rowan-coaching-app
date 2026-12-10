/*
 * Reminder dispatcher: pure functions only (Step 12, Wave 2, owner: Tess).
 * No clock, no network, no storage. Every function takes "now" as an argument.
 * Local time comes from Intl (no libraries) and every instant is stored in UTC (D20).
 * Status: Sandbox/Test. Nothing here sends anything.
 */
import type {
  AppNotification,
  CheckinSubmission,
  IanaZone,
  IsoDate,
  IsoUtc,
  Meeting,
  Reminder,
  ReminderDelivery,
  WorkoutLog,
} from "../domain/types.ts";

export interface QuietHours {
  start: string; // "HH:MM" local
  end: string; // "HH:MM" local
}

const MIN_MS = 60_000;
const DAY_MS = 24 * 60 * MIN_MS;

/* ---------- Local-time helpers (Intl only) ---------- */

interface Parts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: IanaZone): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (f === undefined) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Wall-clock parts of an instant in a zone. */
export function zonedParts(utcMs: number, tz: IanaZone): Parts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(new Date(utcMs))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year ?? 1970,
    month: out.month ?? 1,
    day: out.day ?? 1,
    hour: (out.hour ?? 0) % 24,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  };
}

/** Zone offset from UTC in ms at an instant (local wall clock minus UTC). */
function offsetMs(utcMs: number, tz: IanaZone): number {
  const p = zonedParts(utcMs, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** The client's local calendar date, "YYYY-MM-DD". */
export function localDate(utc: IsoUtc, tz: IanaZone): IsoDate {
  const p = zonedParts(Date.parse(utc), tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

function parseHm(hm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm);
  if (m === null) throw new Error(`Bad time "${hm}", expected HH:MM`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Local wall-clock time -> UTC ms.
 * Ambiguous (fall-back): the first occurrence. Nonexistent (spring-forward gap): shifted
 * forward by the gap, so 02:30 becomes 03:30 local.
 */
export function localToUtcMs(y: number, mo: number, d: number, minutesOfDay: number, tz: IanaZone): number {
  const asUtc = Date.UTC(y, mo - 1, d, 0, minutesOfDay);
  const before = offsetMs(asUtc - DAY_MS, tz);
  const after = offsetMs(asUtc + DAY_MS, tz);
  const candidates = [...new Set([before, after])].map((off) => asUtc - off);
  const valid = candidates.filter((c) => {
    const p = zonedParts(c, tz);
    return p.year === y && p.month === mo && p.day === d && p.hour * 60 + p.minute === minutesOfDay;
  });
  if (valid.length > 0) return Math.min(...valid);
  // Gap: interpret with the offset in force before the jump, which lands after the gap.
  return asUtc - before;
}

function addDays(y: number, mo: number, d: number, n: number): { y: number; mo: number; d: number; dow: number } {
  const t = new Date(Date.UTC(y, mo - 1, d + n));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() };
}

/* ---------- nextOccurrences ---------- */

/** The next `count` send instants (UTC, strictly after `fromUtc`) for a recurring reminder. */
export function nextOccurrences(reminder: Reminder, fromUtc: IsoUtc, count: number): IsoUtc[] {
  if (!reminder.enabled || reminder.days.length === 0 || count <= 0) return [];
  const minutes = parseHm(reminder.localTime);
  const from = Date.parse(fromUtc);
  const start = zonedParts(from, reminder.tz);
  const out: IsoUtc[] = [];
  // At most one occurrence per day, and every week has one if any day is set.
  for (let i = -1; out.length < count && i < count * 7 + 14; i += 1) {
    const day = addDays(start.year, start.month, start.day, i);
    if (!reminder.days.includes(day.dow)) continue;
    const ms = localToUtcMs(day.y, day.mo, day.d, minutes, reminder.tz);
    if (ms > from) out.push(new Date(ms).toISOString());
  }
  return out;
}

/* ---------- Quiet hours ---------- */

/** True when the local time of `utc` falls inside the quiet window (which may cross midnight). */
export function inQuietHours(utc: IsoUtc, tz: IanaZone, quiet: QuietHours): boolean {
  const p = zonedParts(Date.parse(utc), tz);
  const m = p.hour * 60 + p.minute;
  const s = parseHm(quiet.start);
  const e = parseHm(quiet.end);
  if (s === e) return false;
  return s < e ? m >= s && m < e : m >= s || m < e;
}

/** Defers into the end of quiet hours; outside them returns the instant unchanged. */
export function applyQuietHours(utc: IsoUtc, tz: IanaZone, quiet: QuietHours): IsoUtc {
  if (!inQuietHours(utc, tz, quiet)) return utc;
  const p = zonedParts(Date.parse(utc), tz);
  const m = p.hour * 60 + p.minute;
  const s = parseHm(quiet.start);
  const e = parseHm(quiet.end);
  // Crossing midnight and already past the start: the end is tomorrow morning.
  const dayShift = s > e && m >= s ? 1 : 0;
  const day = addDays(p.year, p.month, p.day, dayShift);
  return new Date(localToUtcMs(day.y, day.mo, day.d, e, tz)).toISOString();
}

/* ---------- dueDeliveries ---------- */

export interface DispatchContext {
  recipientId: string;
  quietHours: QuietHours;
  checkinSubmissions: Pick<CheckinSubmission, "weekOf">[];
  workoutLogs: Pick<WorkoutLog, "loggedAt">[];
  /** How far back to look for a send time that has passed but was never delivered. Default 24 h. */
  lookbackMinutes?: number;
}

export type SkipCode = "duplicate" | "complete" | "quiet_hours";

export interface SkippedReminder {
  reminderId: string;
  slot: string;
  code: SkipCode;
  /** Plain-language reason, shown to people. */
  reason: string;
}

export interface DueResult {
  due: ReminderDelivery[];
  skipped: SkippedReminder[];
}

/** Monday of the local week containing `date` ("YYYY-MM-DD"). */
export function weekOfMonday(date: IsoDate): IsoDate {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const back = (dow + 6) % 7;
  const t = addDays(y, m, d, -back);
  return `${t.y}-${pad(t.mo)}-${pad(t.d)}`;
}

export function dueSlotFor(reminder: Reminder, date: IsoDate): string {
  return `${reminder.id}@${date}`;
}

/** Deterministic key: unique (recipient, kind, subject, dueSlot), D14. */
export function dedupeKey(d: Pick<ReminderDelivery, "recipientId" | "kind" | "subjectId" | "dueSlot">): string {
  return [d.recipientId, d.kind, d.subjectId, d.dueSlot].join("|");
}

/** Notification id for a delivery, so writing the same notification twice is one record. */
export function notificationIdFor(d: ReminderDelivery): string {
  return `rdl:${dedupeKey(d)}`;
}

/** Rebuilds the delivery records already represented by notifications (demo has no delivery table). */
export function deliveriesFromNotifications(notifications: Pick<AppNotification, "id" | "createdAt">[]): ReminderDelivery[] {
  const out: ReminderDelivery[] = [];
  for (const n of notifications) {
    if (!n.id.startsWith("rdl:")) continue;
    const [recipientId, kind, subjectId, dueSlot] = n.id.slice(4).split("|");
    if (recipientId === undefined || kind === undefined || subjectId === undefined || dueSlot === undefined) continue;
    out.push({
      id: n.id,
      recipientId,
      kind: kind as ReminderDelivery["kind"],
      subjectId,
      dueSlot,
      dueUtc: n.createdAt,
      channel: "in_app",
      state: "sent",
    });
  }
  return out;
}

function isComplete(r: Reminder, date: IsoDate, ctx: DispatchContext): string | null {
  if (r.kind === "checkin") {
    const week = weekOfMonday(date);
    if (ctx.checkinSubmissions.some((s) => s.weekOf === week)) return "This week's check-in is already in, so there is nothing to remind you about.";
  }
  if (r.kind === "workout") {
    if (ctx.workoutLogs.some((w) => localDate(w.loggedAt, r.tz) === date)) return "Today's workout is already logged, so we are staying quiet.";
  }
  return null;
}

/**
 * Which in-app reminders are due at `nowUtc`. Every reminder that is not due comes back in
 * `skipped` with a reason. Dedupes by reminder + local date, re-checks completion at send
 * time, and never returns a send inside quiet hours.
 */
export function dueDeliveries(
  reminders: Reminder[],
  deliveries: ReminderDelivery[],
  nowUtc: IsoUtc,
  ctx: DispatchContext,
): DueResult {
  const now = Date.parse(nowUtc);
  const lookback = (ctx.lookbackMinutes ?? 24 * 60) * MIN_MS;
  const seen = new Set(deliveries.map(dedupeKey));
  const due: ReminderDelivery[] = [];
  const skipped: SkippedReminder[] = [];

  for (const r of reminders) {
    if (!r.enabled) continue;
    const windowStart = new Date(now - lookback).toISOString();
    for (const scheduled of nextOccurrences(r, windowStart, 3)) {
      if (Date.parse(scheduled) > now) break;
      const date = localDate(scheduled, r.tz);
      const slot = dueSlotFor(r, date);
      const base = { recipientId: ctx.recipientId, kind: r.kind, subjectId: r.id, dueSlot: slot };

      if (seen.has(dedupeKey(base))) {
        skipped.push({ reminderId: r.id, slot, code: "duplicate", reason: `Already sent for ${date}, so no second nudge.` });
        continue;
      }
      const done = isComplete(r, date, ctx);
      if (done !== null) {
        skipped.push({ reminderId: r.id, slot, code: "complete", reason: done });
        continue;
      }
      const effective = applyQuietHours(scheduled, r.tz, ctx.quietHours);
      if (Date.parse(effective) > now) {
        skipped.push({
          reminderId: r.id,
          slot,
          code: "quiet_hours",
          reason: `Held for quiet hours. It will go out at ${formatInZone(effective, r.tz)}.`,
        });
        continue;
      }
      seen.add(dedupeKey(base));
      due.push({ id: `rdl:${dedupeKey(base)}`, ...base, dueUtc: effective, channel: "in_app", state: "scheduled" });
    }
  }
  return { due, skipped };
}

/* ---------- Display ---------- */

/** "Tue, Dec 15, 6:00 PM EST" with the zone named (D20). */
export function formatInZone(utc: IsoUtc, tz: IanaZone): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(utc));
}

/**
 * Shows the time in the viewer's zone and, when the event's zone differs, in the event's zone
 * too (both name their zone). Same zone: one time only.
 */
export function formatForViewer(utc: IsoUtc, viewerTz: IanaZone, eventTz: IanaZone = viewerTz): string {
  const mine = formatInZone(utc, viewerTz);
  if (viewerTz === eventTz) return mine;
  const sameWallClock = formatInZone(utc, eventTz) === mine;
  return sameWallClock ? mine : `${mine} (${formatInZone(utc, eventTz)})`;
}

/* ---------- Calendar file ---------- */

function icsStamp(utc: IsoUtc): string {
  return new Date(utc).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** A single-event .ics. DTSTART and DTEND are UTC, so every calendar app shows the right local time. */
export function buildIcs(meeting: Pick<Meeting, "id" | "title" | "startUtc" | "durationMinutes" | "joinUrl">, nowUtc: IsoUtc): string {
  const end = new Date(Date.parse(meeting.startUtc) + meeting.durationMinutes * MIN_MS).toISOString();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Just Keep Rowan Fitness//Demo//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${meeting.id}@rowan-coaching.example.com`,
    `DTSTAMP:${icsStamp(nowUtc)}`,
    `DTSTART:${icsStamp(meeting.startUtc)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(meeting.title)}`,
    ...(meeting.joinUrl !== undefined ? [`URL:${meeting.joinUrl}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}
