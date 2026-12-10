/*
 * Payment state machine (pure, no I/O). Owner: Hollis. Skills: payments-ledger.
 *
 *   Zelle: pending -> reported (client "I paid") -> verified (coach)
 *                              \-> pending (coach: not received, with a note)
 *   Card:  pending -> paid (ONLY from a verified webhook event) | failed
 *
 * Only `verified` (Zelle) and `paid` (card) count as paid. A redirect proves nothing.
 * Illegal transitions throw. A repeated event id is a no-op.
 */
import type { IsoUtc, PaymentRecord } from "../domain/types.ts";

export class IllegalTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IllegalTransitionError";
  }
}

export function isSettled(rec: Pick<PaymentRecord, "status">): boolean {
  return rec.status === "verified" || rec.status === "paid";
}

function requireState(rec: PaymentRecord, method: PaymentRecord["method"], from: PaymentRecord["status"], action: string): void {
  if (rec.method !== method || rec.status !== from) {
    throw new IllegalTransitionError(`Cannot ${action}: ${rec.method} payment is ${rec.status}`);
  }
}

export function reportZelle(rec: PaymentRecord, input: { reference?: string; paidOn?: string; now: IsoUtc }): PaymentRecord {
  requireState(rec, "zelle", "pending", "report");
  const bits = [input.reference?.trim(), input.paidOn ? `paid on ${input.paidOn}` : undefined].filter(
    (b): b is string => typeof b === "string" && b.length > 0,
  );
  const next: PaymentRecord = { ...rec, status: "reported", reportedAt: input.now, updatedAt: input.now };
  if (bits.length > 0) next.reference = bits.join(" · ");
  return next;
}

export function verifyZelle(rec: PaymentRecord, input: { now: IsoUtc }): PaymentRecord {
  requireState(rec, "zelle", "reported", "verify");
  return { ...rec, status: "verified", verifiedAt: input.now, updatedAt: input.now };
}

/** Coach: "Not received". Back to pending, with a note kept in `reference`. */
export function rejectZelle(rec: PaymentRecord, input: { note?: string; now: IsoUtc }): PaymentRecord {
  requireState(rec, "zelle", "reported", "reject");
  const { reportedAt: _drop, ...rest } = rec;
  const next: PaymentRecord = { ...rest, status: "pending", updatedAt: input.now };
  const note = input.note?.trim();
  next.reference = `Not received${note ? `: ${note}` : ""}`;
  return next;
}

export type CardEventKind = "paid" | "failed";
/** Built ONLY by the signature-verified webhook. */
export interface CardEvent {
  eventId: string;
  kind: CardEventKind;
  now: IsoUtc;
}

export interface CardResult {
  record: PaymentRecord;
  /** False when the event id was already seen (no-op). */
  applied: boolean;
  seen: ReadonlySet<string>;
}

export function applyCardEvent(rec: PaymentRecord, ev: CardEvent, seen: ReadonlySet<string>): CardResult {
  if (seen.has(ev.eventId)) return { record: rec, applied: false, seen };
  requireState(rec, "card", "pending", `apply ${ev.kind} event`);
  const record: PaymentRecord =
    ev.kind === "paid"
      ? { ...rec, status: "paid", verifiedAt: ev.now, updatedAt: ev.now }
      : { ...rec, status: "failed", updatedAt: ev.now };
  return { record, applied: true, seen: new Set([...seen, ev.eventId]) };
}

/* ---------- Coach-only unused-month estimate (docs/payments-stripe.md) ---------- */

export interface EstimateInput {
  monthlyCents: number;
  scheduled: number;
  delivered: number;
  clientNoShows?: number;
  rescheduledPending?: number;
  disputed?: boolean;
}

export interface Estimate {
  cents: number | null;
  basis: string;
  review: "clear" | "ambiguous";
  flags: string[];
}

/**
 * estimate = price x (scheduled - delivered - no-shows) / scheduled. An ESTIMATE only: Rowan
 * decides any refund and actions it manually. Never shown to clients.
 */
export function estimateUnusedMonth(i: EstimateInput): Estimate {
  const flags: string[] = [];
  const noShows = i.clientNoShows ?? 0;
  if (!Number.isInteger(i.scheduled) || i.scheduled <= 0) {
    return { cents: null, basis: "no scheduled calls", review: "ambiguous", flags: ["No scheduled calls: cannot estimate"] };
  }
  if (i.rescheduledPending) flags.push(`${i.rescheduledPending} rescheduled call(s) not yet held`);
  if (noShows) flags.push(`${noShows} client no-show(s): rule not decided`);
  if (i.disputed) flags.push("Client disputes a call");
  const undelivered = Math.max(0, i.scheduled - i.delivered - noShows);
  return {
    cents: Math.round((i.monthlyCents * undelivered) / i.scheduled),
    basis: `${i.monthlyCents} cents x ${undelivered}/${i.scheduled}`,
    review: flags.length > 0 ? "ambiguous" : "clear",
    flags,
  };
}
