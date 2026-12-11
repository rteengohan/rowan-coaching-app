// Auth pages with a mocked Supabase client (synthetic users only; nothing real is contacted).
import { StrictMode, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  exchange: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
  signIn: vi.fn(),
  profileRow: { role: "client", is_super_admin: false } as Record<string, unknown>,
}));

vi.mock("../../src/auth/supabase.ts", () => ({
  supabase: {
    auth: {
      exchangeCodeForSession: h.exchange,
      getSession: h.getSession,
      updateUser: h.updateUser,
      signOut: h.signOut,
      signUp: h.signUp,
      signInWithPassword: h.signIn,
      signInWithOAuth: vi.fn(async () => ({ error: null })),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.profileRow, error: null }) }) }) }),
  },
}));

const { AuthCallback } = await import("../../src/pages/auth/AuthCallback.tsx");
const { ResetPassword } = await import("../../src/pages/auth/ResetPassword.tsx");
const { SignUp } = await import("../../src/pages/auth/SignUp.tsx");
const { SignIn } = await import("../../src/pages/auth/SignIn.tsx");
const { Account } = await import("../../src/pages/app/Account.tsx");
const { AuthProvider, useAuth } = await import("../../src/auth/AuthProvider.tsx");
const { RequireAuth } = await import("../../src/app/RequireAuth.tsx");
const { resetExchangesForTests } = await import("../../src/auth/authUrl.ts");

const user = (id: string) => ({ id, email: `${id}@example.com` });
const session = (id: string) => ({ user: user(id), access_token: "fake-" + id });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

function at(path: string, el: ReactNode, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[path.split("?")[0]!]}>
      <Routes>
        <Route path={path.split("?")[0]} element={el} />
        <Route path="/app" element={<p>APP HOME</p>} />
        <Route path="/" element={<p>PUBLIC HOME</p>} />
      </Routes>
    </MemoryRouter>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
}
function setUrl(url: string, state: unknown = { keep: 1 }) {
  window.history.replaceState(state, "", url);
}

beforeEach(() => {
  resetExchangesForTests();
  for (const f of [h.exchange, h.getSession, h.updateUser, h.signOut, h.signUp, h.signIn]) f.mockReset();
});
afterEach(() => cleanup());

describe("AuthCallback", () => {
  it("exchanges the code once under StrictMode, signs in with the fresh session and scrubs the URL", async () => {
    setUrl("/auth/callback?code=fake-code&state=s1&keep=yes#frag");
    h.exchange.mockResolvedValue({ data: { session: session("u1"), user: user("u1"), redirectType: null }, error: null });
    at("/auth/callback", <AuthCallback />, true);
    await flush();
    expect(h.exchange).toHaveBeenCalledTimes(1);
    expect(screen.getByText("APP HOME")).toBeTruthy();
    expect(window.location.search).toBe("?keep=yes");
    expect(window.location.pathname).toBe("/auth/callback");
    expect(window.history.state).toEqual({ keep: 1 });
    expect(h.getSession).not.toHaveBeenCalled();
  });

  it("without a code it fails and never falls back to an existing session", async () => {
    setUrl("/auth/callback");
    h.getSession.mockResolvedValue({ data: { session: session("old") } });
    at("/auth/callback", <AuthCallback />);
    await flush();
    expect(screen.getByRole("alert").textContent).toMatch(/couldn’t sign you in/);
    expect(h.getSession).not.toHaveBeenCalled();
    expect(h.exchange).not.toHaveBeenCalled();
  });

  it("a provider error or a result without a session fails and scrubs the URL", async () => {
    setUrl("/auth/callback?error=access_denied&error_description=bad");
    at("/auth/callback", <AuthCallback />);
    await flush();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(window.location.search).toBe("");
    cleanup();
    setUrl("/auth/callback?code=fake-2");
    h.exchange.mockResolvedValue({ data: { session: null, user: null }, error: null });
    at("/auth/callback", <AuthCallback />);
    await flush();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(window.location.search).toBe("");
  });

  it("a thrown exchange still clears the code", async () => {
    setUrl("/auth/callback?code=fake-3&flow=pkce");
    h.exchange.mockRejectedValue(new Error("network"));
    at("/auth/callback", <AuthCallback />);
    await flush();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(window.location.search).toBe("");
  });
});

describe("ResetPassword", () => {
  it("accepts only a fresh recovery exchange and updates that same account", async () => {
    setUrl("/auth/reset?code=fake-r1");
    h.exchange.mockResolvedValue({ data: { session: session("u1"), user: user("u1"), redirectType: "recovery" }, error: null });
    h.getSession.mockResolvedValue({ data: { session: session("u1") } });
    h.updateUser.mockResolvedValue({ error: null });
    at("/auth/reset", <ResetPassword />, true);
    await flush();
    expect(h.exchange).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("");
    fireEvent.change(screen.getByLabelText(/New password/), { target: { value: "synthetic-pass-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    await flush();
    expect(h.updateUser).toHaveBeenCalledWith({ password: "synthetic-pass-1" });
    expect(screen.getByText("APP HOME")).toBeTruthy();
  });

  it("refuses a regular sign-in result (not a recovery link)", async () => {
    setUrl("/auth/reset?code=fake-r2");
    h.exchange.mockResolvedValue({ data: { session: session("u1"), user: user("u1"), redirectType: null }, error: null });
    at("/auth/reset", <ResetPassword />);
    await flush();
    expect(screen.queryByLabelText(/New password/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/can’t be used to reset/);
  });

  it("refuses when the account changed or no session remains at submission", async () => {
    for (const current of [session("other"), null]) {
      cleanup();
      resetExchangesForTests();
      h.updateUser.mockReset();
      setUrl("/auth/reset?code=fake-r3");
      h.exchange.mockResolvedValue({ data: { session: session("u1"), user: user("u1"), redirectType: "recovery" }, error: null });
      h.getSession.mockResolvedValue({ data: { session: current } });
      at("/auth/reset", <ResetPassword />);
      await flush();
      fireEvent.change(screen.getByLabelText(/New password/), { target: { value: "synthetic-pass-2" } });
      fireEvent.click(screen.getByRole("button", { name: "Save password" }));
      await flush();
      expect(h.updateUser).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toMatch(/sign-in changed/);
    }
  });

  it("an exchange error clears the code and shows no form", async () => {
    setUrl("/auth/reset?code=fake-r4");
    h.exchange.mockResolvedValue({ data: { session: null, user: null }, error: { message: "expired" } });
    at("/auth/reset", <ResetPassword />);
    await flush();
    expect(window.location.search).toBe("");
    expect(screen.queryByLabelText(/New password/)).toBeNull();
  });
});

describe("sign-out", () => {
  function Wrapped({ children }: { children: ReactNode }) {
    return <AuthProvider>{children}</AuthProvider>;
  }
  it("Account stays put with a retry when the SDK returns an error, and leaves on success", async () => {
    h.getSession.mockResolvedValue({ data: { session: session("u1") } });
    h.signOut.mockResolvedValueOnce({ error: { message: "network" } }).mockResolvedValueOnce({ error: null });
    at("/app/account", <Wrapped><Account /></Wrapped>);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await flush();
    expect(screen.getByRole("alert").textContent).toMatch(/still signed in/);
    expect(screen.queryByText("PUBLIC HOME")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try signing out again" }));
    await flush();
    expect(screen.getByText("PUBLIC HOME")).toBeTruthy();
  });

  it("AuthProvider.signOut rejects on a thrown error too", async () => {
    h.getSession.mockResolvedValue({ data: { session: null } });
    h.signOut.mockRejectedValue(new Error("offline"));
    let result = "";
    function Probe() {
      const a = useAuth();
      return <button onClick={() => void a.signOut().then(() => { result = "ok"; }, () => { result = "rejected"; })}>out</button>;
    }
    at("/x", <Wrapped><Probe /></Wrapped>);
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "out" }));
    await flush();
    expect(result).toBe("rejected");
  });
});

describe("sign-up and sign-in", () => {
  const fill = (label: RegExp, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });
  it("sign-up with an issued session goes straight in; without one it asks to confirm by email", async () => {
    h.signUp.mockResolvedValueOnce({ data: { session: session("n1"), user: user("n1") }, error: null });
    at("/auth/sign-up", <SignUp />);
    fill(/Email/, "new@example.com");
    fill(/Password/, "synthetic-pass-3");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await flush();
    expect(screen.getByText("APP HOME")).toBeTruthy();
    cleanup();
    h.signUp.mockResolvedValueOnce({ data: { session: null, user: user("n2") }, error: null });
    at("/auth/sign-up", <SignUp />);
    fill(/Email/, "new2@example.com");
    fill(/Password/, "synthetic-pass-4");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await flush();
    expect(screen.getByText("Check your email")).toBeTruthy();
    expect(screen.queryByLabelText(/role/i)).toBeNull(); // no role choice, no extra data
  });

  it("bogus credentials get a generic error; valid ones sign in", async () => {
    h.signIn.mockResolvedValueOnce({ data: {}, error: { message: "Invalid login" } }).mockResolvedValueOnce({ data: { session: session("u1") }, error: null });
    at("/auth/sign-in", <SignIn />);
    fill(/Email/, "someone@example.com");
    fill(/Password/, "wrong");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await flush();
    expect(screen.getByRole("alert").textContent).toBe("Email or password is incorrect.");
    fill(/Password/, "synthetic-right");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await flush();
    expect(screen.getByText("APP HOME")).toBeTruthy();
    expect(screen.queryByLabelText(/role|account type/i)).toBeNull();
  });
});

describe("ordinary client account", () => {
  it("is denied the developer-only page even when signed in", async () => {
    h.getSession.mockResolvedValue({ data: { session: session("client1") } });
    h.profileRow = { role: "client", is_super_admin: false };
    at("/agents", <AuthProvider><RequireAuth requireSuperAdmin><p>CONSOLE</p></RequireAuth></AuthProvider>);
    await flush();
    await flush();
    expect(screen.queryByText("CONSOLE")).toBeNull();
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
  });
});
