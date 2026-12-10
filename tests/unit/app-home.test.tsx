import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
afterEach(cleanup);
import { MemoryRouter } from "react-router-dom";

const state = { profile: { isCoach: true, isSuperAdmin: true } as { isCoach: boolean; isSuperAdmin: boolean } };
vi.mock("../../src/auth/AuthProvider.tsx", () => ({
  useAuth: () => ({ status: "signed_in", email: "owner@example.com", profile: state.profile, getAccessToken: async () => null, signOut: async () => {} }),
}));
const { AppHome } = await import("../../src/pages/app/AppHome.tsx");

describe("signed-in home labels", () => {
  it("shows verified roles as Live, never 'Needs account', and client data as Sandbox/Test", () => {
    render(<MemoryRouter><AppHome /></MemoryRouter>);
    expect(screen.getByTestId("badge-coach").textContent).toContain("Verified for this account");
    expect(screen.getByTestId("badge-developer").textContent).toContain("Verified for this account");
    expect(screen.queryByText("Needs account")).toBeNull();
    expect(screen.getByTestId("client-data-status").textContent).toContain("Sandbox/Test");
    expect(screen.getByRole("link", { name: "Agents console" })).toBeTruthy();
  });

  it("a coach-only account shows the developer role as not present and no console link", () => {
    state.profile = { isCoach: true, isSuperAdmin: false };
    render(<MemoryRouter><AppHome /></MemoryRouter>);
    expect(screen.getByTestId("badge-developer").textContent).toContain("Not on this account");
    expect(screen.queryByRole("link", { name: "Agents console" })).toBeNull();
  });
});
