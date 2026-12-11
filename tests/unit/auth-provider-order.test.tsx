// Out-of-order auth events (simulated, mocked Supabase; no real accounts or data).
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Session = { user: { id: string; email?: string }; access_token: string };
type Row = { role: string; is_super_admin: boolean; display_name?: string };
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const h = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: unknown) => void),
  getSession: null as null | (() => Promise<{ data: { session: unknown } }>),
  profileCalls: [] as string[],
  // One entry per profile read, in call order (the same account can have several reads in flight).
  reads: [] as Array<{ id: string; done: boolean; resolve: (v: unknown) => void }>,
}));

vi.mock("../../src/auth/supabase.ts", () => ({
  supabase: {
    auth: {
      getSession: () => h.getSession!(),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        h.listener = cb;
        return { data: { subscription: { unsubscribe: () => { h.listener = null; } } } };
      },
      signOut: async () => {},
    },
    from: () => ({
      select: () => ({
        eq: (_col: string, id: string) => ({
          maybeSingle: () => {
            h.profileCalls.push(id);
            let resolve!: (v: unknown) => void;
            const promise = new Promise((res) => { resolve = res; });
            h.reads.push({ id, done: false, resolve });
            return promise;
          },
        }),
      }),
    }),
  },
}));

const { AuthProvider, useAuth } = await import("../../src/auth/AuthProvider.tsx");

function Probe() {
  const a = useAuth();
  return <p data-testid="probe">{[a.status, a.userId ?? "-", a.profile ? (a.profile.isSuperAdmin ? "admin" : "member") : "-"].join("|")}</p>;
}
const probe = () => screen.getByTestId("probe").textContent;
const session = (id: string): Session => ({ user: { id, email: `${id}@example.com` }, access_token: `tok-${id}` });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); await Promise.resolve(); });
const fire = async (event: string, s: Session | null) => { await act(async () => { h.listener!(event, s); }); await flush(); };
/** Answer the OLDEST open profile read for `id` (or a specific read index). */
const answer = async (id: string, value: unknown, index?: number) => {
  // The provider defers each read with setTimeout (nested timers can be clamped), so wait for it.
  const open = () => (index === undefined ? h.reads.find((x) => x.id === id && !x.done) : h.reads[index]);
  for (let i = 0; i < 50 && !open(); i++) await act(async () => { await new Promise((r) => setTimeout(r, 2)); });
  const r = open();
  if (!r) throw new Error("no open profile read for " + id);
  r.done = true;
  await act(async () => { r.resolve(value); });
  await flush();
};
const profile = (id: string, row: Row, index?: number) => answer(id, { data: row, error: null }, index);
const failed = (id: string, index?: number) => answer(id, { data: null, error: { message: "network" } }, index);

const ADMIN: Row = { role: "client", is_super_admin: true };
const MEMBER: Row = { role: "client", is_super_admin: false };

beforeEach(() => {
  h.listener = null;
  h.profileCalls = [];
  h.reads = [];
  h.getSession = async () => ({ data: { session: null } });
});
afterEach(() => cleanup());

describe("AuthProvider ignores stale auth work", () => {
  it("a slow profile for A cannot overwrite a later sign-out", async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await fire("SIGNED_IN", session("A"));
    expect(probe()).toBe("loading|-|-");
    await fire("SIGNED_OUT", null);
    expect(probe()).toBe("signed_out|-|-");
    await profile("A", ADMIN);
    expect(probe()).toBe("signed_out|-|-");
  });

  it("a slow profile for A cannot overwrite a later account B", async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await fire("SIGNED_IN", session("A"));
    await fire("SIGNED_IN", session("B"));
    await profile("B", MEMBER);
    expect(probe()).toBe("signed_in|B|member");
    await profile("A", ADMIN);
    expect(probe()).toBe("signed_in|B|member"); // A's admin role never lands on B
  });

  it("a late initial getSession cannot overwrite a newer sign-in", async () => {
    const initial = deferred<{ data: { session: unknown } }>();
    h.getSession = () => initial.promise;
    render(<AuthProvider><Probe /></AuthProvider>);
    await fire("SIGNED_IN", session("B"));
    await profile("B", MEMBER);
    expect(probe()).toBe("signed_in|B|member");
    await act(async () => { initial.resolve({ data: { session: session("A") } }); });
    await flush();
    expect(probe()).toBe("signed_in|B|member");
    expect(h.profileCalls).toEqual(["B"]); // A's profile was never even requested
  });

  it("A is not rendered (nor A's role) while B's profile loads", async () => {
    h.getSession = async () => ({ data: { session: session("A") } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await profile("A", ADMIN);
    expect(probe()).toBe("signed_in|A|admin");
    await act(async () => { h.listener!("SIGNED_IN", session("B")); }); // receipt, before any deferred work
    expect(probe()).toBe("loading|-|-");
    await flush();
    expect(probe()).toBe("loading|-|-");
    await profile("B", MEMBER);
    expect(probe()).toBe("signed_in|B|member");
  });

  it("same-account refresh: no flash, deferred revalidation, and a revoked role is applied", async () => {
    h.getSession = async () => ({ data: { session: session("A") } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await profile("A", ADMIN);
    const calls = h.profileCalls.length;
    let duringCallback = -1;
    act(() => {
      h.listener!("TOKEN_REFRESHED", { ...session("A"), access_token: "tok-A-2" });
      duringCallback = h.profileCalls.length; // measured synchronously, inside the callback turn
    });
    expect(duringCallback).toBe(calls); // nothing queried inside the auth callback
    expect(probe()).toBe("signed_in|A|admin"); // stays mounted, no loading flash
    await flush();
    expect(h.profileCalls.length).toBe(calls + 1); // deferred revalidation
    expect(probe()).toBe("signed_in|A|admin");
    await profile("A", MEMBER); // the server row no longer grants admin
    expect(probe()).toBe("signed_in|A|member");
  });

  it("a failed revalidation clears privileged flags; the next successful read recovers", async () => {
    h.getSession = async () => ({ data: { session: session("A") } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await profile("A", ADMIN);
    await fire("USER_UPDATED", session("A"));
    await failed("A");
    expect(probe()).toBe("signed_in|A|-"); // still signed in, but no role
    await fire("TOKEN_REFRESHED", session("A"));
    expect(probe()).toBe("signed_in|A|-");
    await profile("A", ADMIN);
    expect(probe()).toBe("signed_in|A|admin");
  });

  it("a delayed same-user revalidation cannot overwrite a sign-out or account B", async () => {
    h.getSession = async () => ({ data: { session: session("A") } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await profile("A", MEMBER);
    await fire("TOKEN_REFRESHED", session("A")); // revalidation read for A stays open
    const stale = h.reads.length - 1;
    await fire("SIGNED_OUT", null);
    await profile("A", ADMIN, stale);
    expect(probe()).toBe("signed_out|-|-");

    await fire("SIGNED_IN", session("A"));
    await profile("A", MEMBER);
    await fire("TOKEN_REFRESHED", session("A"));
    const staleA = h.reads.length - 1;
    await fire("SIGNED_IN", session("B"));
    await profile("A", ADMIN, staleA);
    expect(probe()).toBe("loading|-|-");
    await profile("B", MEMBER);
    expect(probe()).toBe("signed_in|B|member");
  });

  it("errors and unmount: a failed initial read signs out; late results after unmount are ignored", async () => {
    h.getSession = () => Promise.reject(new Error("offline"));
    const view = render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    expect(probe()).toBe("signed_out|-|-");
    await fire("SIGNED_IN", session("A"));
    view.unmount();
    await act(async () => { h.reads.find((r) => r.id === "A")?.resolve({ data: ADMIN, error: null }); });
    expect(h.listener).toBeNull(); // unsubscribed
  });
});
