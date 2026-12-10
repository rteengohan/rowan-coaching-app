import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import questionsFile from "../../content/checkin-questions.json";
import { createDemoStore } from "../../src/demo/store.ts";
import type { DemoStore } from "../../src/demo/store-contract.ts";
import { CheckIn } from "../../src/pages/demo/CheckIn.tsx";

let store: DemoStore;
let n = 0;

beforeEach(async () => {
  n += 1;
  store = createDemoStore({ dbName: `checkin-page-${n}-${Date.now()}` });
  await store.load();
});
afterEach(() => cleanup());

async function fillAndWait(texts: string[]) {
  const boxes = await screen.findAllByRole("textbox");
  texts.forEach((t, i) => fireEvent.change(boxes[i] as HTMLElement, { target: { value: t } }));
}

describe("CheckIn page", () => {
  it("renders exactly the questions in the JSON file, in order", async () => {
    render(<CheckIn store={store} />);
    const items = await screen.findAllByTestId("checkin-question");
    // Data-driven: the page shows every question in the file. Step 15 may add a fourth through
    // the Agents console, so never assume a fixed count beyond the original three.
    expect(items).toHaveLength(questionsFile.questions.length);
    expect(questionsFile.questions.length).toBeGreaterThanOrEqual(3);
    questionsFile.questions.forEach((q, i) => {
      expect(items[i]?.textContent).toContain(q.prompt);
    });
  });

  it("submits one submission and does not duplicate on a second send", async () => {
    render(<CheckIn store={store} />);
    await fillAndWait(["Finished three workouts", "Busy mornings", "A 10-minute walk on Tuesday"]);
    fireEvent.click(screen.getByTestId("checkin-submit"));
    await waitFor(async () => {
      const s = await store.load();
      expect(s.checkinSubmissions).toHaveLength(1);
    });

    // Edit and resend: same id, still one record.
    fireEvent.click(await screen.findByRole("button", { name: "Edit and resend" }));
    await fillAndWait(["Finished four workouts"]);
    fireEvent.click(await screen.findByTestId("checkin-submit"));
    await waitFor(async () => {
      const s = await store.load();
      expect(s.checkinSubmissions).toHaveLength(1);
      expect(s.checkinSubmissions[0]?.answers[0]?.text).toBe("Finished four workouts");
      expect(s.checkinSubmissions[0]?.id).toMatch(/^checkin-\d{4}-\d{2}-\d{2}$/);
    });
  });

  it("shows the saved answers read-only after sending", async () => {
    render(<CheckIn store={store} />);
    await fillAndWait(["Finished three workouts", "", "A 10-minute walk on Tuesday"]);
    fireEvent.click(screen.getByTestId("checkin-submit"));
    const saved = await screen.findAllByTestId("checkin-saved-answer");
    expect(saved).toHaveLength(questionsFile.questions.length);
    expect(saved[0]?.textContent).toContain("Finished three workouts");
    expect(saved[2]?.textContent).toContain("A 10-minute walk on Tuesday");
    expect(screen.queryByTestId("checkin-submit")).toBeNull();
  });

  it("keeps a draft private: the coach view does not show it", async () => {
    render(<CheckIn store={store} />);
    await fillAndWait(["Secret draft words"]);
    fireEvent.click(screen.getByTestId("checkin-save"));
    await waitFor(async () => {
      const s = await store.load();
      expect(s.checkinAnswers.some((a) => a.answer === "Secret draft words")).toBe(true);
      expect(s.checkinSubmissions).toHaveLength(0);
    });
    cleanup();

    await store.setRole("coach");
    render(<CheckIn store={store} />);
    expect(await screen.findByText(/No check-ins have been sent yet/)).toBeTruthy();
    expect(screen.queryByText(/Secret draft words/)).toBeNull();
  });

  it("lets the coach flag a submitted check-in once", async () => {
    render(<CheckIn store={store} />);
    await fillAndWait(["Finished three workouts"]);
    fireEvent.click(screen.getByTestId("checkin-submit"));
    await screen.findAllByTestId("checkin-saved-answer");
    cleanup();

    await store.setRole("coach");
    const before = (await store.load()).followUps.length;
    render(<CheckIn store={store} />);
    fireEvent.click(await screen.findByRole("button", { name: "Flag for call" }));
    await waitFor(async () => expect((await store.load()).followUps).toHaveLength(before + 1));
    expect(await screen.findByRole("button", { name: "Flagged for call" })).toBeTruthy();
  });
});
