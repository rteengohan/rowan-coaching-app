import "fake-indexeddb/auto";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { clearMedia, getMediaUrl, putMedia, SAMPLE_CLIP_REF } from "../../src/capture/media-store.ts";
import { CaptureSheet } from "../../src/capture/CaptureSheet.tsx";
import type { CaptureAttachment } from "../../src/capture/CaptureSheet.tsx";

describe("media-store", () => {
  beforeEach(() => {
    let n = 0;
    vi.stubGlobal("URL", Object.assign(URL, {
      createObjectURL: vi.fn(() => `blob:fake/${++n}`),
      revokeObjectURL: vi.fn(),
    }));
  });
  afterEach(async () => {
    await clearMedia();
    vi.unstubAllGlobals();
  });

  it("puts, gets and clears media, revoking object URLs", async () => {
    const ref = await putMedia(new Blob(["abc"], { type: "image/png" }));
    expect(ref.startsWith("media:")).toBe(true);
    const url = await getMediaUrl(ref);
    expect(url).toMatch(/^blob:/);
    expect(await getMediaUrl(ref)).toBe(url); // cached, one URL per ref
    await clearMedia();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
    expect(await getMediaUrl(ref)).toBeNull();
  });

  it("returns null for an unknown ref", async () => {
    expect(await getMediaUrl("media:does-not-exist")).toBeNull();
  });

  it("resolves SAMPLE_CLIP_REF to the static clip URL", async () => {
    expect(SAMPLE_CLIP_REF).toBe("sample:form-clip");
    expect(await getMediaUrl(SAMPLE_CLIP_REF)).toBe("/media/sample-form-clip.webm");
  });
});

describe("CaptureSheet", () => {
  afterEach(() => cleanup());

  it("attaches the sample clip without calling getUserMedia", () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    const onAttach = vi.fn<(a: CaptureAttachment) => void>();
    render(createElement(CaptureSheet, { open: true, onClose: () => {}, onAttach }));
    fireEvent.click(screen.getByTestId("use-sample-clip"));
    expect(onAttach).toHaveBeenCalledTimes(1);
    const a = onAttach.mock.calls[0]?.[0];
    expect(a?.isSample).toBe(true);
    expect(a?.kind).toBe("video");
    expect(a?.mediaRef).toBe(SAMPLE_CLIP_REF);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("renders nothing when closed", () => {
    const { container } = render(createElement(CaptureSheet, { open: false, onClose: () => {}, onAttach: () => {} }));
    expect(container.innerHTML).toBe("");
  });

  it("rejects an oversize video with a friendly error", async () => {
    localStorage.clear();
    render(createElement(CaptureSheet, { open: true, onClose: () => {}, onAttach: () => {} }));
    fireEvent.click(screen.getByTestId("pick-video"));
    fireEvent.click(screen.getByRole("button", { name: "I understand, continue" }));
    const big = new File(["x"], "big.mp4", { type: "video/mp4" });
    Object.defineProperty(big, "size", { value: 101 * 1024 * 1024 });
    fireEvent.change(screen.getByTestId("video-input"), { target: { files: [big] } });
    expect((await screen.findByTestId("capture-error")).textContent).toContain("demo limit is 100 MB");
  });
});
