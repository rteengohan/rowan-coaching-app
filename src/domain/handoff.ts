/*
 * Weekly handoff logic (owner: Ines). Pure functions only: no I/O, no clock, no ids.
 * The demo store (src/demo/store.ts) supplies `now` and new ids and persists the result.
 *
 * Rules enforced here (and re-enforced by the queries, as defence in depth):
 * - D25: a draft is private, even from the coach. Coach views and the agenda only ever see
 *   items whose status is "shared". Coach actions on a draft are rejected.
 * - D7: ids are client-generated UUIDs, so every transition is idempotent by id.
 * - D27: the agenda is a deterministic roll-up. No AI, no randomness.
 */
import type { DemoState } from "../demo/store-contract.ts";
import type { CaptureItem, CoachAction, FollowUp, IsoUtc, ShareMode, Uuid } from "./types.ts";

/* ---------- Errors ---------- */

export type HandoffErrorCode =
  | "unknown_item"
  | "item_is_draft"
  | "item_already_shared"
  | "unknown_follow_up"
  | "id_conflict"
  | "empty_text";

export class HandoffError extends Error {
  readonly code: HandoffErrorCode;
  constructor(code: HandoffErrorCode, message: string) {
    super(message);
    this.name = "HandoffError";
    this.code = code;
  }
}

/* ---------- Queries ---------- */

function byTimeThenId<T extends { id: Uuid }>(time: (x: T) => string) {
  return (a: T, b: T): number => {
    const ta = time(a);
    const tb = time(b);
    if (ta !== tb) return ta < tb ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  };
}

function sharedIds(s: DemoState): Set<Uuid> {
  return new Set(s.items.filter((i) => i.status === "shared").map((i) => i.id));
}

/** Items the coach may see: shared only (D25). Ordered by sharedAt, then id. */
export function coachVisibleItems(s: DemoState): CaptureItem[] {
  return s.items
    .filter((i) => i.status === "shared")
    .sort(byTimeThenId((i) => i.sharedAt ?? i.createdAt));
}

/**
 * Next-call agenda: every shared item the coach flagged for the call, once per item,
 * paired with its (first) flag action. Ordered by flagged time, then item id.
 * A flag that somehow points at a draft or a missing item is ignored (D25).
 */
export function agendaItems(s: DemoState): { item: CaptureItem; action: CoachAction }[] {
  const visible = new Map(coachVisibleItems(s).map((i) => [i.id, i] as const));
  const firstFlag = new Map<Uuid, CoachAction>();
  for (const a of [...s.coachActions].sort(byTimeThenId((x) => x.createdAt))) {
    if (a.kind === "flag_for_call" && visible.has(a.itemId) && !firstFlag.has(a.itemId)) {
      firstFlag.set(a.itemId, a);
    }
  }
  const rows: { item: CaptureItem; action: CoachAction }[] = [];
  for (const [itemId, action] of firstFlag) {
    const item = visible.get(itemId);
    if (item) rows.push({ item, action });
  }
  return rows.sort((a, b) => {
    if (a.action.createdAt !== b.action.createdAt) return a.action.createdAt < b.action.createdAt ? -1 : 1;
    return a.item.id < b.item.id ? -1 : a.item.id > b.item.id ? 1 : 0;
  });
}

/**
 * The client's Today panel ("coach actions for this client"): coach replies on shared
 * items (oldest first), open follow-ups (oldest first) and the items flagged for the call.
 */
export function todayActions(s: DemoState): { replies: CoachAction[]; followUps: FollowUp[]; flagged: CaptureItem[] } {
  const shared = sharedIds(s);
  return {
    replies: s.coachActions
      .filter((a) => a.kind === "reply" && shared.has(a.itemId))
      .sort(byTimeThenId((a) => a.createdAt)),
    followUps: s.followUps.filter((f) => f.status === "open").sort(byTimeThenId((f) => f.createdAt)),
    flagged: agendaItems(s).map((r) => r.item),
  };
}

/* ---------- Transitions (pure; used by the demo store) ---------- */

export interface Transition<T> {
  state: DemoState;
  result: T;
  /** False when the call was an idempotent repeat: nothing to persist, nobody to notify. */
  changed: boolean;
}

function findItem(s: DemoState, id: Uuid): CaptureItem | undefined {
  return s.items.find((i) => i.id === id);
}

function requireShared(s: DemoState, id: Uuid): CaptureItem {
  const item = findItem(s, id);
  if (!item) throw new HandoffError("unknown_item", "No such item.");
  if (item.status !== "shared") throw new HandoffError("item_is_draft", "Drafts are private and cannot be acted on by the coach.");
  return item;
}

function replaceById<T extends { id: Uuid }>(list: T[], next: T): T[] {
  const idx = list.findIndex((x) => x.id === next.id);
  if (idx === -1) return [...list, next];
  const copy = [...list];
  copy[idx] = next;
  return copy;
}

export function applySaveDraft(
  s: DemoState,
  input: Omit<CaptureItem, "status" | "shareMode" | "sharedAt">,
): Transition<CaptureItem> {
  const existing = findItem(s, input.id);
  if (existing && existing.status === "shared") {
    throw new HandoffError("item_already_shared", "This item is already shared and can no longer be edited as a draft.");
  }
  // Force draft fields even if the caller smuggled share fields in at runtime.
  const { status: _s, shareMode: _m, sharedAt: _a, ...rest } = input as CaptureItem;
  void _s; void _m; void _a;
  const draft: CaptureItem = {
    ...rest,
    createdAt: existing?.createdAt ?? input.createdAt,
    status: "draft",
  };
  return { state: { ...s, items: replaceById(s.items, draft) }, result: draft, changed: true };
}

export function applyDiscard(s: DemoState, id: Uuid): Transition<void> {
  const existing = findItem(s, id);
  if (!existing) return { state: s, result: undefined, changed: false };
  if (existing.status !== "draft") {
    throw new HandoffError("item_already_shared", "A shared item can't be discarded from this device.");
  }
  return { state: { ...s, items: s.items.filter((i) => i.id !== id) }, result: undefined, changed: true };
}

export function applyShare(s: DemoState, id: Uuid, mode: ShareMode, now: IsoUtc): Transition<CaptureItem> {
  const existing = findItem(s, id);
  if (!existing) throw new HandoffError("unknown_item", "No such item.");
  if (existing.status === "shared") return { state: s, result: existing, changed: false };
  const shared: CaptureItem = { ...existing, status: "shared", shareMode: mode, sharedAt: now };
  return { state: { ...s, items: replaceById(s.items, shared) }, result: shared, changed: true };
}

export function applyCoachReply(
  s: DemoState,
  itemId: Uuid,
  text: string,
  actionId: Uuid,
  now: IsoUtc,
): Transition<CoachAction> {
  requireShared(s, itemId);
  const existing = s.coachActions.find((a) => a.id === actionId);
  if (existing) {
    if (existing.kind !== "reply" || existing.itemId !== itemId) {
      throw new HandoffError("id_conflict", "That action id is already used for something else.");
    }
    return { state: s, result: existing, changed: false };
  }
  const trimmed = text.trim();
  if (!trimmed) throw new HandoffError("empty_text", "A reply needs some text.");
  const action: CoachAction = { id: actionId, itemId, kind: "reply", text: trimmed, createdAt: now };
  return { state: { ...s, coachActions: [...s.coachActions, action] }, result: action, changed: true };
}

export function applyFlagForCall(
  s: DemoState,
  itemId: Uuid,
  note: string | undefined,
  newId: Uuid,
  now: IsoUtc,
): Transition<CoachAction> {
  requireShared(s, itemId);
  const existing = s.coachActions.find((a) => a.kind === "flag_for_call" && a.itemId === itemId);
  if (existing) return { state: s, result: existing, changed: false };
  const action: CoachAction = { id: newId, itemId, kind: "flag_for_call", text: (note ?? "").trim(), createdAt: now };
  return { state: { ...s, coachActions: [...s.coachActions, action] }, result: action, changed: true };
}

export function applyAddFollowUp(
  s: DemoState,
  input: Omit<FollowUp, "id" | "status" | "createdAt" | "completedAt"> & { id?: Uuid },
  newId: Uuid,
  now: IsoUtc,
): Transition<FollowUp> {
  const id = input.id ?? newId;
  const existing = s.followUps.find((f) => f.id === id);
  if (existing) return { state: s, result: existing, changed: false };
  // A follow-up tied to an item must point at a shared item, so it cannot reveal a draft (D25).
  if (input.itemId !== undefined) requireShared(s, input.itemId);
  const text = input.text.trim();
  if (!text) throw new HandoffError("empty_text", "A follow-up needs some text.");
  const followUp: FollowUp = { ...input, id, text, status: "open", createdAt: now };
  return { state: { ...s, followUps: [...s.followUps, followUp] }, result: followUp, changed: true };
}

export function applyCompleteFollowUp(s: DemoState, id: Uuid, now: IsoUtc): Transition<FollowUp> {
  const existing = s.followUps.find((f) => f.id === id);
  if (!existing) throw new HandoffError("unknown_follow_up", "No such follow-up.");
  if (existing.status === "done") return { state: s, result: existing, changed: false };
  const done: FollowUp = { ...existing, status: "done", completedAt: now };
  return { state: { ...s, followUps: replaceById(s.followUps, done) }, result: done, changed: true };
}
