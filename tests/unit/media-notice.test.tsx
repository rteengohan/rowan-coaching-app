import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptureSheet } from "../../src/capture/CaptureSheet.tsx";
import { clearMedia } from "../../src/capture/media-store.ts";
import { DEMO_MEDIA_SCOPE, hasMediaAcknowledgement, MEDIA_NOTICE_VERSION } from "../../src/capture/media-notice.ts";
import { createInitialState } from "../../src/demo/seed.ts";
import type { DemoStore } from "../../src/demo/store-contract.ts";
import { AskRowanFood } from "../../src/pages/demo/AskRowanFood.tsx";
import Capture, { clearCaptures, MediaScope } from "../../src/pilot/Capture.tsx";

const action = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const accept = () => action("I understand, continue");
const decline = () => action("Continue without media");
const getUserMedia = vi.fn();
function logger(scope = "sample", onChange = vi.fn()) {
  return <MediaScope.Provider value={scope}>
    <Capture value={[]} label="Session" accept="both" onChange={onChange}/>
  </MediaScope.Provider>;
}
const sheet = (open = true, onAttach = vi.fn()) => <CaptureSheet open={open} onClose={vi.fn()} onAttach={onAttach}/>;

beforeEach(() => {
  localStorage.clear();
  getUserMedia.mockReset();
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("First-use media notice", () => {
  it("asks before opening a camera and leaves the workout usable after cancellation", () => {
    render(logger());
    action("Photo");
    expect(screen.getByRole("dialog", { name: "Before you add media" }).textContent).toMatch(/without encryption or backup/);
    expect(screen.getByText(/background conversations/)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
    decline();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    const picker = vi.spyOn(screen.getByLabelText("Session from device"), "click");
    action("Upload");
    expect(picker).not.toHaveBeenCalled();
    accept();
    expect(picker).toHaveBeenCalledOnce();
    action("Upload");
    expect(picker).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps versioned timestamps separate by workspace, account and reset", async () => {
    const first = "personal/athlete-a";
    const ui = render(logger(first));
    action("Upload"); accept();
    expect(localStorage.length).toBe(1);
    const key = localStorage.key(0)!;
    const stored = JSON.parse(localStorage.getItem(key)!);
    expect(stored).toEqual({ version: MEDIA_NOTICE_VERSION, acceptedAt: expect.any(String) });
    expect(new Date(stored.acceptedAt).toISOString()).toEqual(stored.acceptedAt);
    expect(hasMediaAcknowledgement(first)).toBe(true);
    for (const scope of ["personal/athlete-b", "practice", "sample", DEMO_MEDIA_SCOPE]) {
      expect(hasMediaAcknowledgement(scope)).toBe(false);
    }
    ui.rerender(logger("practice"));
    action("Upload"); accept();
    await clearCaptures("practice");
    expect(hasMediaAcknowledgement("practice")).toBe(false);
    expect(hasMediaAcknowledgement(first)).toBe(true);
    localStorage.setItem(key, JSON.stringify({ ...stored, version: 0 }));
    expect(hasMediaAcknowledgement(first)).toBe(false);
    localStorage.setItem(key, JSON.stringify({ ...stored, acceptedAt: "yesterday" }));
    expect(hasMediaAcknowledgement(first)).toBe(false);
    localStorage.setItem(key, "broken");
    expect(hasMediaAcknowledgement(first)).toBe(false);
  });

  it("cancels pending access when switching accounts", () => {
    const ui = render(logger("personal/a"));
    action("Photo");
    ui.rerender(logger("personal/b"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("never opens the picker or saves incoming files if storage is blocked", async () => {
    const change = vi.fn();
    render(logger("practice", change));
    const input = screen.getByLabelText("Session from device");
    const picker = vi.spyOn(input, "click");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Quota exceeded"); });
    action("Upload"); accept();
    expect(picker).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/storage/);
    decline();
    fireEvent.change(input, { target: { files: [new File(["x"], "workout.jpg", { type: "image/jpeg" })] } });
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/privacy/);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Storage denied"); });
    expect(hasMediaAcknowledgement("practice")).toBe(false);
  });

  it.each([["Photo", "Device camera"], ["Record", "Device video camera"]])("asks before native %s fallback", (mode, input) => {
    vi.stubGlobal("navigator", {});
    render(logger());
    const picker = vi.spyOn(screen.getByLabelText(input!), "click");
    action(mode!);
    expect(picker).not.toHaveBeenCalled();
    accept();
    expect(picker).toHaveBeenCalledOnce();
  });

  it("keeps bundled examples immediate with no permissions or acknowledgement", async () => {
    const fetchSample = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["sample"], { type: "video/webm" }) });
    vi.stubGlobal("fetch", fetchSample);
    const change = vi.fn();
    render(logger("sample", change));
    fireEvent.click(screen.getByText("Try sample media"));
    action("Use sample squat clip");
    await waitFor(() => expect(change).toHaveBeenCalledOnce());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it("gates both demo pickers, preserves the demo sample, and clears consent on reset", async () => {
    const onAttach = vi.fn();
    render(sheet(true, onAttach));
    const video = vi.spyOn(screen.getByTestId("video-input"), "click");
    const photo = vi.spyOn(screen.getByTestId("photo-input"), "click");
    action("Record or choose a video");
    expect(video).not.toHaveBeenCalled();
    expect(screen.getByText(/sample Coach view/)).toBeTruthy();
    decline();
    action("Use sample clip");
    expect(onAttach).toHaveBeenCalledOnce();
    expect(hasMediaAcknowledgement(DEMO_MEDIA_SCOPE)).toBe(false);
    action("Take or choose a photo");
    expect(photo).not.toHaveBeenCalled();
    accept();
    expect(photo).toHaveBeenCalledOnce();
    expect(hasMediaAcknowledgement(DEMO_MEDIA_SCOPE)).toBe(true);
    await clearMedia();
    expect(hasMediaAcknowledgement(DEMO_MEDIA_SCOPE)).toBe(false);
  });

  it("preserves typed food questions when a client declines a photo", () => {
    render(<AskRowanFood state={createInitialState()} store={{} as DemoStore} today="2026-12-11" todayOf={() => "2026-12-11"}/>);
    const text = screen.getByTestId("wwrd-text") as HTMLTextAreaElement;
    fireEvent.change(text, { target: { value: "How do I plan dinner?" } });
    const picker = vi.spyOn(screen.getByTestId("wwrd-photo-input"), "click");
    action(/Add a food photo/); decline();
    expect(picker).not.toHaveBeenCalled();
    expect(text.value).toBe("How do I plan dinner?");
    action(/Add a food photo/); accept();
    expect(picker).toHaveBeenCalledOnce();
  });

  it("waits for acceptance before voice permission and releases late microphone access", async () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
    const stop = vi.fn();
    let grant!: () => void;
    getUserMedia.mockImplementation(() => new Promise(resolve => { grant = () => resolve({ getTracks: () => [{ stop }] }); }));
    const ui = render(sheet());
    action("Record a voice note");
    expect(getUserMedia).not.toHaveBeenCalled();
    accept();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    ui.rerender(sheet(false));
    await act(async () => { grant(); });
    expect(stop).toHaveBeenCalledOnce();
  });
});
