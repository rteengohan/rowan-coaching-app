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
  profiles: new Map<string, { promise: Promise<unknown>; resolve: (v: unknown) => void }>(),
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
            let d = h.profiles.get(id);
            if (!d) {
              let resolve!: (v: unknown) => void;
              const promise = new Promise((res) => { resolve = res; });
              d = { promise, resolve };
              h.profiles.set(id, d);
            }
            return d.promise;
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
const profile = async (id: string, row: Row) => { await act(async () => { h.profiles.get(id)!.resolve({ data: row, error: null }); }); await flush(); };

const ADMIN: Row = { role: "client", is_super_admin: true };
const MEMBER: Row = { role: "client", is_super_admin: false };

beforeEach(() => {
  h.listener = null;
  h.profileCalls = [];
  h.profiles = new Map();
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

  it("a same-account token refresh keeps the verified profile without a flash or a new query", async () => {
    h.getSession = async () => ({ data: { session: session("A") } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    await profile("A", ADMIN);
    const calls = h.profileCalls.length;
    await act(async () => { h.listener!("TOKEN_REFRESHED", { ...session("A"), access_token: "tok-A-2" }); });
    expect(probe()).toBe("signed_in|A|admin");
    await flush();
    expect(probe()).toBe("signed_in|A|admin");
    expect(h.profileCalls.length).toBe(calls);
  });

  it("errors and unmount: a failed initial read signs out; late results after unmount are ignored", async () => {
    h.getSession = () => Promise.reject(new Error("offline"));
    const view = render(<AuthProvider><Probe /></AuthProvider>);
    await flush();
    expect(probe()).toBe("signed_out|-|-");
    await fire("SIGNED_IN", session("A"));
    view.unmount();
    await act(async () => { h.profiles.get("A")?.resolve({ data: ADMIN, error: null }); });
    expect(h.listener).toBeNull(); // unsubscribed
  });
});
