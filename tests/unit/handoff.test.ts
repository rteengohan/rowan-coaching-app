import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { agendaItems, coachVisibleItems, todayActions } from "../../src/domain/handoff.ts";
import { createDemoStore } from "../../src/demo/store.ts";
import { DEMO_CLIENT_ID, createInitialState } from "../../src/demo/seed.ts";
import type { DemoState } from "../../src/demo/store-contract.ts";

let counter = 0;
/** A fresh, isolated IndexedDB database per test. */
function freshStore() {
  const dbName = `rowan-demo-test-${Date.now()}-${counter++}`;
  return { dbName, store: createDemoStore({ dbName }) };
}

function draftInput(note = "Fictional note: knee drifts in on the last squat rep") {
  return {
    id: crypto.randomUUID(),
    clientId: DEMO_CLIENT_ID,
    kind: "video" as const,
    note,
    mediaRef: "sample:form-clip",
    createdAt: new Date().toISOString(),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("handoff domain + demo store", () => {
  it("first load returns the seed: client view, version 1, no items", async () => {
    const { store } = freshStore();
    const s = await store.load();
    expect(s.role).toBe("client");
    expect(s.version).toBe(1);
    expect(s.items).toEqual([]);
    expect(s.followUps).toEqual([]);
  });

  it("D25: a draft is invisible to coachVisibleItems, the agenda and today's actions", async () => {
    const { store } = freshStore();
    await store.load();
    const d = await store.saveDraft(draftInput());
    expect(d.status).toBe("draft");
    const s = await store.load();
    expect(s.items).toHaveLength(1);
    expect(coachVisibleItems(s)).toEqual([]);
    expect(agendaItems(s)).toEqual([]);
    expect(todayActions(s).flagged).toEqual([]);
  });

  it("saveDraft forces draft status even if share fields are smuggled in", async () => {
    const { store } = freshStore();
    const sneaky = { ...draftInput(), status: "shared", shareMode: "send_now", sharedAt: new Date().toISOString() };
    const d = await store.saveDraft(sneaky as unknown as ReturnType<typeof draftInput>);
    expect(d.status).toBe("draft");
    expect(d.shareMode).toBeUndefined();
    expect(d.sharedAt).toBeUndefined();
    expect(coachVisibleItems(await store.load())).toEqual([]);
  });

  it("sharing twice yields one item with the same sharedAt and mode", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    const first = await store.shareItem(d.id, "send_now");
    const second = await store.shareItem(d.id, "save_for_call");
    expect(second.sharedAt).toBe(first.sharedAt);
    expect(second.shareMode).toBe("send_now");
    const s = await store.load();
    expect(s.items.filter((i) => i.id === d.id)).toHaveLength(1);
    expect(coachVisibleItems(s).map((i) => i.id)).toEqual([d.id]);
  });

  it("rapid double tap (concurrent share calls) is serialized into one effect", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    const [a, b] = await Promise.all([store.shareItem(d.id, "send_now"), store.shareItem(d.id, "send_now")]);
    expect(a.sharedAt).toBe(b.sharedAt);
    expect((await store.load()).items).toHaveLength(1);
  });

  it("saveDraft rejects an id that is already shared", async () => {
    const { store } = freshStore();
    const input = draftInput();
    await store.saveDraft(input);
    await store.shareItem(input.id, "send_now");
    await expect(store.saveDraft({ ...input, note: "edited" })).rejects.toThrow(/already shared/);
  });

  it("coach reply and flag on a draft or an unknown id reject, and change nothing", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    await expect(store.coachReply(d.id, "Looks fine")).rejects.toMatchObject({ code: "item_is_draft" });
    await expect(store.flagForCall(d.id)).rejects.toMatchObject({ code: "item_is_draft" });
    await expect(store.coachReply(crypto.randomUUID(), "Hi")).rejects.toMatchObject({ code: "unknown_item" });
    await expect(store.flagForCall(crypto.randomUUID())).rejects.toMatchObject({ code: "unknown_item" });
    expect((await store.load()).coachActions).toEqual([]);
  });

  it("a follow-up cannot point at a draft (D25)", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    await expect(
      // id passed explicitly: the contract type currently keeps `id` required (see hand-off).
      store.addFollowUp({ id: crypto.randomUUID(), clientId: DEMO_CLIENT_ID, itemId: d.id, text: "Film a side view", owner: "client" }),
    ).rejects.toMatchObject({ code: "item_is_draft" });
  });

  it("flagging is idempotent per item and the agenda contains the flagged items in order", async () => {
    const { store } = freshStore();
    const a = await store.saveDraft(draftInput("Fictional: squat depth?"));
    const b = await store.saveDraft(draftInput("Fictional: rest times?"));
    const c = await store.saveDraft(draftInput("Fictional: not flagged"));
    for (const x of [a, b, c]) await store.shareItem(x.id, "save_for_call");
    // Fake only Date, so IndexedDB callbacks still run; flag b clearly before a.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T15:00:00.000Z"));
    const f1 = await store.flagForCall(b.id, "Talk about rest");
    const f1again = await store.flagForCall(b.id, "different note");
    expect(f1again.id).toBe(f1.id);
    vi.setSystemTime(new Date("2026-12-10T15:00:05.000Z"));
    await store.flagForCall(a.id);
    const s = await store.load();
    expect(s.coachActions.filter((x) => x.kind === "flag_for_call")).toHaveLength(2);
    const agenda = agendaItems(s);
    // Flagged time, then id: b was flagged first.
    expect(agenda.map((r) => r.item.id)).toEqual([b.id, a.id]);
    expect(agenda.map((r) => r.item.id)).not.toContain(c.id);
    expect(agenda[0]?.action.text).toBe("Talk about rest");
  });

  it("agenda order ties on flagged time are broken by item id", () => {
    const t = "2026-12-10T15:00:00.000Z";
    const base = createInitialState();
    const mk = (id: string) => ({
      id, clientId: DEMO_CLIENT_ID, kind: "text" as const, status: "shared" as const,
      shareMode: "save_for_call" as const, createdAt: t, sharedAt: t,
    });
    const s: DemoState = {
      ...base,
      items: [mk("bbbb"), mk("aaaa"), { ...mk("cccc"), status: "draft", shareMode: undefined, sharedAt: undefined }],
      coachActions: [
        { id: "f2", itemId: "bbbb", kind: "flag_for_call", text: "", createdAt: t },
        { id: "f1", itemId: "aaaa", kind: "flag_for_call", text: "", createdAt: t },
        // A flag pointing at a draft must never surface (defence in depth).
        { id: "f3", itemId: "cccc", kind: "flag_for_call", text: "", createdAt: t },
      ],
    };
    expect(agendaItems(s).map((r) => r.item.id)).toEqual(["aaaa", "bbbb"]);
  });

  it("todayActions returns the coach reply and the open follow-up; completing twice is a no-op", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    await store.shareItem(d.id, "send_now");
    const replyId = crypto.randomUUID();
    const reply = await store.coachReply(d.id, "Push the knees out over the toes.", replyId);
    const replyAgain = await store.coachReply(d.id, "Push the knees out over the toes.", replyId);
    expect(replyAgain).toEqual(reply);
    const fuId = crypto.randomUUID();
    const fu = await store.addFollowUp({ id: fuId, clientId: DEMO_CLIENT_ID, itemId: d.id, text: "Film a side view", owner: "client" });
    const fuAgain = await store.addFollowUp({ id: fuId, clientId: DEMO_CLIENT_ID, itemId: d.id, text: "Film a side view", owner: "client" });
    expect(fuAgain).toEqual(fu);

    let t = todayActions(await store.load());
    expect(t.replies.map((r) => r.id)).toEqual([reply.id]);
    expect(t.followUps.map((f) => f.id)).toEqual([fu.id]);

    let notified = 0;
    const off = store.subscribe(() => notified++);
    const done1 = await store.completeFollowUp(fu.id);
    const done2 = await store.completeFollowUp(fu.id);
    off();
    expect(done2).toEqual(done1);
    expect(done1.status).toBe("done");
    expect(notified).toBe(1);
    t = todayActions(await store.load());
    expect(t.followUps).toEqual([]);
  });

  it("subscribe notifies after every change and stops after unsubscribe", async () => {
    const { store } = freshStore();
    await store.load();
    const seen: DemoState[] = [];
    const off = store.subscribe((s) => seen.push(s));
    const d = await store.saveDraft(draftInput());
    await store.shareItem(d.id, "send_now");
    await store.shareItem(d.id, "send_now"); // idempotent repeat: no change, no notification
    await store.setRole("coach"); // VIEW ONLY switch
    expect(store.getRole()).toBe("coach");
    off();
    await store.setRole("client");
    expect(seen.map((s) => [s.items[0]?.status, s.role])).toEqual([
      ["draft", "client"],
      ["shared", "client"],
      ["shared", "coach"],
    ]);
  });

  it("reset restores the seed (no items) and bumps the version", async () => {
    const { store } = freshStore();
    const d = await store.saveDraft(draftInput());
    await store.shareItem(d.id, "send_now");
    await store.flagForCall(d.id);
    await store.setRole("coach");
    const r1 = await store.reset();
    expect(r1.version).toBe(2);
    expect(r1.items).toEqual([]);
    expect(r1.coachActions).toEqual([]);
    expect(r1.followUps).toEqual([]);
    expect(r1.role).toBe("client");
    expect(r1.workoutLogs.map((l) => l.id)).toEqual(createInitialState().workoutLogs.map((l) => l.id));
    const r2 = await store.reset();
    expect(r2.version).toBe(3);
  });

  it("reload: a new store instance on the same dbName sees the data", async () => {
    const { dbName, store } = freshStore();
    const d = await store.saveDraft(draftInput());
    await store.shareItem(d.id, "save_for_call");
    await store.setRole("coach");
    const reopened = createDemoStore({ dbName });
    const s = await reopened.load();
    expect(s.items.map((i) => [i.id, i.status])).toEqual([[d.id, "shared"]]);
    expect(reopened.getRole()).toBe("coach");
  });

  it("two dbNames are isolated", async () => {
    const one = freshStore();
    const two = freshStore();
    await one.store.saveDraft(draftInput());
    expect((await two.store.load()).items).toEqual([]);
    expect((await one.store.load()).items).toHaveLength(1);
  });

  it("upsert is id-keyed (a retried message does not duplicate)", async () => {
    const { store } = freshStore();
    const before = (await store.load()).messages.length;
    const msg = { id: crypto.randomUUID(), clientId: DEMO_CLIENT_ID, from: "client" as const, text: "Fictional hello", sentAt: new Date().toISOString() };
    await store.upsert("messages", msg);
    await store.upsert("messages", { ...msg, text: "Fictional hello (edited)" });
    const msgs = (await store.load()).messages;
    expect(msgs).toHaveLength(before + 1);
    expect(msgs.find((m) => m.id === msg.id)?.text).toBe("Fictional hello (edited)");
  });
});
