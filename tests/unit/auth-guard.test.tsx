import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { AuthState } from "../../src/auth/AuthProvider.tsx";

const state: { current: AuthState } = { current: undefined as unknown as AuthState };
vi.mock("../../src/auth/AuthProvider.tsx", () => ({ useAuth: () => state.current }));

import { RequireAuth } from "../../src/app/RequireAuth.tsx";

const base = { getAccessToken: async () => null, signOut: async () => {} };
function show(s: Partial<AuthState> & Pick<AuthState, "status">, props: { requireSuperAdmin?: boolean; requireCoach?: boolean } = {}) {
  state.current = { ...base, ...s };
  render(
    <RequireAuth {...props}>
      <p data-testid="secret">inside</p>
    </RequireAuth>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.setItem("demo-role", "coach");
});

describe("RequireAuth fails closed", () => {
  it.each(["unconfigured", "loading", "signed_out"] as const)("denies when %s", (status) => {
    show({ status }, { requireSuperAdmin: true });
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
    expect(screen.queryByTestId("secret")).toBeNull();
  });

  it("denies a signed-in user without the super admin flag", () => {
    show({ status: "signed_in", userId: "u1", profile: { isSuperAdmin: false, isCoach: true } }, { requireSuperAdmin: true });
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
    expect(screen.queryByTestId("secret")).toBeNull();
  });

  it("denies when the profile is null", () => {
    show({ status: "signed_in", userId: "u1", profile: null }, { requireSuperAdmin: true });
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
  });

  it("denies a coach requirement without the coach flag (flags are independent)", () => {
    show({ status: "signed_in", userId: "u1", profile: { isSuperAdmin: true, isCoach: false } }, { requireCoach: true });
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
  });

  it("allows a super admin", () => {
    show({ status: "signed_in", userId: "u1", profile: { isSuperAdmin: true, isCoach: false } }, { requireSuperAdmin: true });
    expect(screen.getByTestId("secret")).toBeTruthy();
    expect(screen.queryByTestId("auth-denied")).toBeNull();
  });

  it("allows a plain signed-in user when no flag is required", () => {
    show({ status: "signed_in", userId: "u1", profile: { isSuperAdmin: false, isCoach: false } });
    expect(screen.getByTestId("secret")).toBeTruthy();
  });

  it("never reads the demo role", () => {
    show({ status: "signed_out" }, { requireSuperAdmin: true });
    expect(screen.queryByTestId("secret")).toBeNull();
    const src = String(RequireAuth);
    expect(src).not.toMatch(/useDemo|demo-role|DemoRole/);
  });
});
