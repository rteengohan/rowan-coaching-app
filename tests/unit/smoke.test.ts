import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { routes } from "../../src/app/routes.tsx";
import { copy } from "../../src/copy/strings.ts";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(createElement(RouterProvider, { router }));
  return router;
}

afterEach(cleanup);

describe("route table smoke", () => {
  it("renders the home page at /", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(copy.home.title);
    expect(screen.queryByTestId("auth-denied")).toBeNull();
  });

  it("redirects /demo to /demo/today", () => {
    const router = renderAt("/demo");
    expect(router.state.location.pathname).toBe("/demo/today");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(copy.today.loadingTitle);
  });

  it.each(["/agents", "/app/x", "/app"])("fails closed at %s", (path) => {
    renderAt(path);
    expect(screen.getByTestId("auth-denied")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sign-in required (Needs account)");
    expect(screen.queryByText("Agents console")).toBeNull();
    expect(screen.queryByText("Your coaching")).toBeNull();
  });

  it("wires Install at /install", () => {
    renderAt("/install");
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByTestId("auth-denied")).toBeNull();
  });

  it("renders the 404 page for unknown paths", () => {
    renderAt("/no-such-page");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Page not found");
  });
});
