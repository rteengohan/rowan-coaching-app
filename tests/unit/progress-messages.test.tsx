import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoStore } from "../../src/demo/store.ts";
import { seedWeek } from "../../src/demo/seed.ts";
import { Progress } from "../../src/pages/demo/Progress.tsx";
import { Messages } from "../../src/pages/demo/Messages.tsx";

let counter = 0;
function freshStore() {
  counter += 1;
  return createDemoStore({ dbName: `progress-messages-test-${counter}-${Date.now()}` });
}

afterEach(() => cleanup());

describe("Progress", () => {
  it("hides weigh-ins by default and shows them after enabling", async () => {
    const store = freshStore();
    render(<MemoryRouter><Progress store={store} /></MemoryRouter>);

    expect(await screen.findByTestId("weighins-off")).toBeTruthy();
    expect(screen.queryByTestId("weighins-form")).toBeNull();
    expect(screen.queryByTestId("weighin-value")).toBeNull();

    fireEvent.click(screen.getByTestId("weighins-enable"));

    expect(await screen.findByTestId("weighins-form")).toBeTruthy();
    expect(screen.getByTestId("weighins-private")).toBeTruthy();
    expect((await store.load()).prefs.weighInsEnabled).toBe(true);

    // Add one weigh-in with a unit, then hide the section again.
    fireEvent.change(screen.getByTestId("weighin-value"), { target: { value: "68.5" } });
    fireEvent.change(screen.getByTestId("weighin-unit"), { target: { value: "lb" } });
    fireEvent.click(screen.getByTestId("weighin-add"));
    await waitFor(() => expect(screen.getAllByTestId("weighin-row")).toHaveLength(1));
    expect(screen.getByTestId("weighin-row").textContent).toContain("68.5 lb");

    fireEvent.click(screen.getByTestId("weighins-disable"));
    expect(await screen.findByTestId("weighins-off")).toBeTruthy();
    // Hiding keeps the entry on the device.
    expect((await store.load()).weighIns).toHaveLength(1);
  });

  it("persists a challenge check-off and does not duplicate it on a double click", async () => {
    const store = freshStore();
    render(<MemoryRouter><Progress store={store} /></MemoryRouter>);

    const day = seedWeek.challenge.startDate;
    const button = await screen.findByTestId(`challenge-day-${day}`);
    expect(screen.getByTestId("challenge-count").textContent).toContain("0 of 7 days");

    fireEvent.click(button);
    await waitFor(() => expect(screen.getByTestId("challenge-count").textContent).toContain("1 of 7 days"));

    const saved = (await store.load()).challengeCheckins.filter((c) => c.day === day);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.done).toBe(true);

    // Two quick clicks in a row: still exactly one record for that day.
    const again = screen.getByTestId(`challenge-day-${day}`);
    fireEvent.click(again);
    fireEvent.click(again);
    await waitFor(() => expect(screen.getByTestId(`challenge-day-${day}`).hasAttribute("disabled")).toBe(false));
    const after = (await store.load()).challengeCheckins.filter((c) => c.day === day);
    expect(after).toHaveLength(1);
    expect(after[0]?.id).toBe(saved[0]?.id);
  });
});

describe("Messages", () => {
  it("sends exactly one message per send", async () => {
    const store = freshStore();
    render(
      <MemoryRouter>
        <Messages store={store} />
      </MemoryRouter>,
    );

    await screen.findByTestId("message-thread");
    const before = screen.getAllByTestId("message-row").length;
    expect(screen.getByTestId("messages-today-note").textContent).toContain(
      "Shared items and replies also appear on Today.",
    );

    fireEvent.change(screen.getByTestId("message-text"), { target: { value: "Quick question about my squat." } });
    fireEvent.click(screen.getByTestId("message-send"));

    await waitFor(() => expect(screen.getAllByTestId("message-row")).toHaveLength(before + 1));
    const fromClient = (await store.load()).messages.filter((m) => m.text === "Quick question about my squat.");
    expect(fromClient).toHaveLength(1);
    expect(fromClient[0]?.from).toBe("client");

    // The box clears after a successful send, so a second click sends nothing new.
    fireEvent.click(screen.getByTestId("message-send"));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getAllByTestId("message-row")).toHaveLength(before + 1);
  });
});
