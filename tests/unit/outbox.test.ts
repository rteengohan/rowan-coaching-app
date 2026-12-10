import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { backoffMs, enqueue, flush, pending } from "../../src/pwa/outbox.ts";
import type { OutboxOp } from "../../src/pwa/outbox.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("outbox", () => {
  it("enqueue twice with the same id leaves one pending op", async () => {
    expect(await enqueue({ id: A, kind: "note", payload: { text: "first" } })).toBe(true);
    expect(await enqueue({ id: A, kind: "note", payload: { text: "second" } })).toBe(false);
    const list = await pending();
    expect(list).toHaveLength(1);
    expect(list[0]?.payload).toEqual({ text: "first" });
  });

  it("flush sends each id once, in order, and empties the outbox", async () => {
    await enqueue({ id: A, kind: "note", payload: 1 });
    await enqueue({ id: B, kind: "note", payload: 2 });
    const calls: string[] = [];
    const res = await flush(async (op) => {
      calls.push(op.id);
    });
    expect(calls).toEqual([A, B]);
    expect(res.sent).toEqual([A, B]);
    expect(await pending()).toHaveLength(0);
  });

  it("a failing send keeps the op with attempts=1 and a backoff", async () => {
    await enqueue({ id: A, kind: "note", payload: 1 });
    const t0 = 1_000_000;
    const res = await flush(
      async () => {
        throw new Error("tunnel");
      },
      { now: () => t0 }
    );
    expect(res.failed).toEqual([A]);
    const [op] = await pending();
    expect(op?.attempts).toBe(1);
    expect(op?.lastError).toBe("tunnel");
    expect(op?.nextAttemptAt).toBe(t0 + backoffMs(1));

    // Too early: skipped, send not called.
    let calls = 0;
    const early = await flush(async () => void calls++, { now: () => t0 + 1 });
    expect(calls).toBe(0);
    expect(early.skipped).toEqual([A]);

    // After the backoff: sent and removed.
    const later = await flush(async () => void calls++, { now: () => t0 + backoffMs(1) });
    expect(calls).toBe(1);
    expect(later.sent).toEqual([A]);
    expect(await pending()).toHaveLength(0);
  });

  it("a failed op does not block the ones behind it", async () => {
    await enqueue({ id: A, kind: "note", payload: 1 });
    await enqueue({ id: B, kind: "note", payload: 2 });
    const res = await flush(async (op: OutboxOp) => {
      if (op.id === A) throw new Error("boom");
    });
    expect(res.failed).toEqual([A]);
    expect(res.sent).toEqual([B]);
    expect((await pending()).map((o) => o.id)).toEqual([A]);
  });

  it("concurrent flushes never send the same id twice", async () => {
    await enqueue({ id: A, kind: "note", payload: 1 });
    await enqueue({ id: B, kind: "note", payload: 2 });
    const calls: string[] = [];
    const send = async (op: OutboxOp): Promise<void> => {
      calls.push(op.id);
      await new Promise((r) => setTimeout(r, 10));
    };
    await Promise.all([flush(send), flush(send), flush(send)]);
    expect(calls.sort()).toEqual([A, B]);
    expect(await pending()).toHaveLength(0);
  });
});
