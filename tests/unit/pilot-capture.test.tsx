import { Blob as NativeBlob } from "node:buffer";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Capture, { MediaPreview, MediaScope, clearCaptures, saveCapture } from "../../src/pilot/Capture";

// In-memory IndexedDB and synthetic bytes only. Use the native structured-cloneable
// Blob instead of jsdom's implementation, which serializes into an empty object.
function Harness({ initial = [], scope = "sample", changed }: {
  initial?: string[];
  scope?: string;
  changed?: (refs: string[]) => void;
}) {
  const [refs, setRefs] = useState(initial);
  return <MediaScope.Provider value={scope}>
    <Capture label="Workout" accept="both" value={refs} onChange={next => { setRefs(next); changed?.(next); }} />
  </MediaScope.Provider>;
}
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const firstRequest = (name: string) => {
  click(name);
  click("I understand, continue");
};
const blob = (type: string, text = "synthetic media") => new Blob([text], { type });
const mockStream = () => {
  const camera = { stop: vi.fn() };
  const mic = { stop: vi.fn() };
  const stream = { getTracks: () => [camera, mic] };
  return { camera, mic, stream };
};
class TestRecorder {
  state = "inactive";
  mimeType = "video/webm;codecs=vp8,opus";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: blob(this.mimeType, "synthetic recording") });
    this.onstop?.();
  }
}

const getUserMedia = vi.fn();
const makePreview = vi.fn((_: Blob) => "blob:synthetic-preview");
const revoke = vi.fn();
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
  vi.stubGlobal("Blob", NativeBlob);
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = makePreview;
    static revokeObjectURL = revoke;
  });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("MediaRecorder", TestRecorder);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Calendar media", () => {
  it("stores an upload, previews its bytes again after remount and removes only on confirmation", async () => {
    const changed = vi.fn<(refs: string[]) => void>();
    const ui = render(<Harness changed={changed}/>);
    firstRequest("Upload");
    fireEvent.change(screen.getByLabelText("Workout from device"), { target: { files: [blob("image/jpeg")] } });
    expect((await screen.findByAltText("Your saved photo")).getAttribute("src")).toBe("blob:synthetic-preview");
    expect(await makePreview.mock.calls[0]?.[0].text()).toBe("synthetic media");
    const ref = changed.mock.calls[0]![0][0]!;
    ui.unmount();
    expect(revoke).toHaveBeenCalledWith("blob:synthetic-preview");
    const reloaded = render(<Harness initial={[ref]} changed={changed}/>);
    await screen.findByAltText("Your saved photo");
    click("Remove");
    click("Keep");
    expect(changed).toHaveBeenCalledTimes(1);
    click("Remove");
    click("Delete from device");
    await waitFor(() => expect(changed).toHaveBeenLastCalledWith([]));
    reloaded.unmount();
    render(<MediaPreview mediaRef={ref}/>);
    expect(await screen.findByText(/Preview unavailable/)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("rejects another account's reference and clears only the selected scope", async () => {
    const a = await saveCapture(blob("image/jpeg"), "client", "photo");
    const b = await saveCapture(blob("image/jpeg"), "client/2", "photo");
    const preview = (scope: string, ref: string) => <MediaScope.Provider value={scope}><MediaPreview mediaRef={ref}/></MediaScope.Provider>;
    const ui = render(preview("client", b));
    expect(screen.getByText("Attachment unavailable")).toBeTruthy();
    expect(makePreview).not.toHaveBeenCalled();
    await clearCaptures("client");
    ui.rerender(preview("client", a));
    await screen.findByText(/Preview unavailable/);
    ui.rerender(preview("client/2", b));
    expect(await screen.findByAltText("Your saved photo")).toBeTruthy();
  });

  it("rejects empty, unsupported, oversize, and video-for-photo files before saving", async () => {
    await expect(saveCapture(blob("image/png", ""), "sample", "photo")).rejects.toThrow(/empty/);
    await expect(saveCapture(blob("text/html"), "sample", "both")).rejects.toThrow(/Use a photo/);
    await expect(saveCapture(blob("video/mp4"), "sample", "photo")).rejects.toThrow(/Choose a photo/);
    for (const [type, limit] of [["image/jpeg", 15], ["video/quicktime", 50]] as const) {
      const oversized = blob(type);
      Object.defineProperty(oversized, "size", { value: limit * 1024 * 1024 + 1 });
      await expect(saveCapture(oversized, "sample", "both")).rejects.toThrow(limit + " MB");
    }
    render(<Harness/>);
    firstRequest("Upload");
    fireEvent.change(screen.getByLabelText("Workout from device"), { target: { files: [blob("image/svg+xml")] } });
    expect((await screen.findByRole("alert")).textContent).toContain("Use a photo");
    expect(makePreview).not.toHaveBeenCalled();
  });

  it("keeps upload available after camera denial and asks for audio only for video", async () => {
    getUserMedia.mockRejectedValue(new Error("Permission denied"));
    render(<Harness/>);
    firstRequest("Photo");
    await screen.findByText(/Allow camera access/);
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
    click("Record");
    await screen.findByText(/Allow camera and microphone/);
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true }));
    expect((screen.getByRole("button", { name: "Upload" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("records with sound, saves the generated clip and stops both tracks", async () => {
    const { stream, camera, mic } = mockStream();
    getUserMedia.mockResolvedValue(stream);
    const changed = vi.fn<(refs: string[]) => void>();
    render(<Harness changed={changed}/>);
    firstRequest("Record");
    await screen.findByLabelText("Camera preview");
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true }));
    click("Start recording");
    click("Stop & save");
    await screen.findByLabelText("Your recorded clip");
    expect(changed.mock.calls[0]?.[0][0]).toMatch(/^jkr\/v1\/sample\/clip\//);
    expect(await makePreview.mock.calls[0]?.[0].text()).toBe("synthetic recording");
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });

  it("saves an in-app still frame as JPEG and releases the camera", async () => {
    const camera = { stop: vi.fn() };
    getUserMedia.mockResolvedValue({ getTracks: () => [camera] });
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(callback => {
      callback(blob("image/jpeg", "synthetic frame"));
    });
    render(<Harness/>);
    firstRequest("Photo");
    const preview = await screen.findByLabelText("Camera preview");
    Object.defineProperties(preview, { videoWidth: { value: 640 }, videoHeight: { value: 480 } });
    click("Save photo");
    await screen.findByAltText("Your saved photo");
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
    expect(drawImage).toHaveBeenCalledWith(preview, 0, 0);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.9);
    expect(await makePreview.mock.calls[0]?.[0].text()).toBe("synthetic frame");
    expect(camera.stop).toHaveBeenCalledTimes(1);
  });

  it.each(["discard", "unmount"])("does not save a recording on %s and releases all tracks", async action => {
    const { stream, camera, mic } = mockStream();
    getUserMedia.mockResolvedValue(stream);
    const changed = vi.fn();
    const ui = render(<Harness changed={changed}/>);
    firstRequest("Record");
    await screen.findByLabelText("Camera preview");
    click("Start recording");
    if (action === "discard") click("Discard clip");
    ui.unmount();
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(mic.stop).toHaveBeenCalledTimes(1);
    expect(changed).not.toHaveBeenCalled();
  });

  it("releases a stream immediately if permission resolves after leaving", async () => {
    const { stream, camera, mic } = mockStream();
    let grant!: () => void;
    getUserMedia.mockImplementation(() => new Promise(resolve => { grant = () => resolve(stream); }));
    const ui = render(<Harness/>);
    firstRequest("Record");
    ui.unmount();
    await act(async () => { grant(); });
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(mic.stop).toHaveBeenCalledTimes(1);
  });
});
