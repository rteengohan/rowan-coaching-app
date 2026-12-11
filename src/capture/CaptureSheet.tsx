import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, JSX } from "react";
import { Button } from "../ui/index.ts";
import { deleteMedia, putMedia, SAMPLE_CLIP_REF } from "./media-store.ts";
import { MediaPreview } from "./MediaPreview.tsx";
import { useMediaNotice } from "./MediaNotice.tsx";
import { DEMO_MEDIA_SCOPE, hasMediaAcknowledgement } from "./media-notice.ts";

export interface CaptureAttachment {
  kind: "video" | "photo" | "voice";
  mediaRef: string;
  mimeType: string;
  name: string;
  isSample: boolean;
}

/** Demo size limits (stored locally only). */
export const MAX_BYTES = { video: 100 * 1024 * 1024, photo: 15 * 1024 * 1024, voice: 20 * 1024 * 1024 } as const;
const MAX_VOICE_SECONDS = 120;

type Kind = CaptureAttachment["kind"];
type VoiceState = "idle" | "recording" | "denied" | "unsupported";
interface Staged {
  kind: Kind;
  mediaRef: string;
  mimeType: string;
  name: string;
}

const mb = (n: number): string => `${Math.round(n / (1024 * 1024))} MB`;

/** Picks a recording type the browser supports (Safari: MP4, Chromium: WebM). */
function pickAudioMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const prefs = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
  return prefs.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

export function CaptureSheet(p: { open: boolean; onClose(): void; onAttach(a: CaptureAttachment): void }): JSX.Element | null {
  const [staged, setStaged] = useState<Staged | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voice, setVoice] = useState<VoiceState>("idle");
  const [seconds, setSeconds] = useState(0);
  const videoInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const generation = useRef(0);
  const privacy = useMediaNotice(DEMO_MEDIA_SCOPE, p.open);
  const stagedRef = useRef<Staged | null>(null);
  stagedRef.current = staged;

  function stopTracks(): void {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  // Closing the sheet discards an unattached draft and releases the microphone.
  useEffect(() => {
    if (p.open) return;
    const s = stagedRef.current;
    if (s) void deleteMedia(s.mediaRef);
    setStaged(null);
    setError(null);
    setVoice("idle");
    setSeconds(0);
  }, [p.open]);

  useEffect(() => () => {
    ++generation.current;
    const rec = recorder.current;
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      if (rec.state !== "inactive") rec.stop();
    }
    recorder.current = null;
    stopTracks();
  }, [p.open]);

  if (!p.open) return null;

  async function stage(kind: Kind, blob: Blob, name: string, mimeType: string): Promise<void> {
    const session = generation.current;
    if (blob.size > MAX_BYTES[kind]) {
      const what = kind === "voice" ? "voice note" : kind;
      setError(`That ${what} is ${mb(blob.size)}. The demo limit is ${mb(MAX_BYTES[kind])}. Try a shorter one.`);
      return;
    }
    if (blob.size === 0) {
      setError("That file is empty. Please try again.");
      return;
    }
    try {
      const mediaRef = await putMedia(blob);
      if (generation.current !== session) { await deleteMedia(mediaRef); return; }
      setError(null);
      setStaged({ kind, mediaRef, mimeType, name });
    } catch {
      setError("Could not keep that on this device. Storage may be full or blocked.");
    }
  }

  function onFile(kind: "video" | "photo") {
    return (e: ChangeEvent<HTMLInputElement>): void => {
      const file = hasMediaAcknowledgement(DEMO_MEDIA_SCOPE) ? e.target.files?.[0] : undefined;
      e.target.value = "";
      if (!file) return;
      const okType = kind === "video" ? file.type.startsWith("video/") : file.type.startsWith("image/");
      if (!okType) {
        setError(`That file is not a ${kind}. Please choose a ${kind}.`);
        return;
      }
      void stage(kind, file, file.name || `${kind}-${Date.now()}`, file.type);
    };
  }

  async function startVoice(): Promise<void> {
    const session = ++generation.current;
    const mime = pickAudioMime();
    if (mime === null || !navigator.mediaDevices?.getUserMedia) {
      setVoice("unsupported");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== generation.current || document.hidden) {
        s.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = s;
      const rec = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s);
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const type = rec.mimeType || mime || "audio/webm";
        stopTracks();
        setVoice("idle");
        const ext = type.includes("mp4") ? "m4a" : "webm";
        void stage("voice", new Blob(chunks, { type }), `voice-note.${ext}`, type);
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setVoice("recording");
      timer.current = window.setInterval(() => {
        setSeconds((n) => {
          if (n + 1 >= MAX_VOICE_SECONDS && rec.state !== "inactive") rec.stop();
          return n + 1;
        });
      }, 1000);
    } catch (err) {
      if (session !== generation.current) return;
      stopTracks();
      const name = err instanceof DOMException ? err.name : "";
      setVoice(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unsupported");
    }
  }

  function stopVoice(): void {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }

  function useSample(): void {
    p.onAttach({ kind: "video", mediaRef: SAMPLE_CLIP_REF, mimeType: "video/webm", name: "Sample form clip", isSample: true });
  }

  function useThis(): void {
    if (!staged) return;
    p.onAttach({ kind: staged.kind, mediaRef: staged.mediaRef, mimeType: staged.mimeType, name: staged.name, isSample: false });
    setStaged(null); // the attached blob now belongs to the caller; do not delete it on close
  }

  function discard(): void {
    if (staged) void deleteMedia(staged.mediaRef);
    setStaged(null);
    setError(null);
  }

  const hidden = { position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" } as const;

  if (staged) {
    const label = staged.kind === "video" ? "Preview of your video" : staged.kind === "photo" ? "Preview of your photo" : "Preview of your voice note";
    return (
      <div className="stack" data-testid="capture-preview">
        <MediaPreview mediaRef={staged.mediaRef} kind={staged.kind} label={label} />
        <p>{staged.name}</p>
        <div className="cluster">
          <Button variant="primary" onClick={useThis} data-testid="use-this">
            Use this
          </Button>
          <Button variant="secondary" onClick={discard} data-testid="retake">
            Retake
          </Button>
          <Button variant="ghost" onClick={discard} data-testid="remove-capture">
            Remove
          </Button>
        </div>
        <p className="hint">Stored on this device only (sample mode)</p>
      </div>
    );
  }

  return (
    <div className="stack" data-testid="capture-sheet">
      {privacy.notice}
      <Button variant="primary" block onClick={useSample} data-testid="use-sample-clip">
        Use sample clip
      </Button>
      <p className="hint">A bodyweight squat clip, for demo only. It is not your goblet squat plan. No camera or microphone needed.</p>

      <div className="stack">
        <Button variant="secondary" block onClick={() => privacy.request(() => videoInput.current?.click())} data-testid="pick-video">
          Record or choose a video
        </Button>
        <input ref={videoInput} type="file" accept="video/*" capture="environment" onChange={onFile("video")} style={hidden} tabIndex={-1} aria-hidden="true" data-testid="video-input" />
        <Button variant="secondary" block onClick={() => privacy.request(() => photoInput.current?.click())} data-testid="pick-photo">
          Take or choose a photo
        </Button>
        <input ref={photoInput} type="file" accept="image/*" capture="environment" onChange={onFile("photo")} style={hidden} tabIndex={-1} aria-hidden="true" data-testid="photo-input" />

        {voice === "recording" ? (
          <Button variant="danger" block onClick={stopVoice} data-testid="stop-voice">
            Stop recording ({seconds}s)
          </Button>
        ) : (
          <Button variant="secondary" block onClick={() => privacy.request(() => void startVoice())} data-testid="record-voice">
            Record a voice note
          </Button>
        )}
      </div>

      {voice === "denied" && (
        <p role="alert" data-testid="voice-denied">
          Microphone access was blocked. You can allow it in your browser settings, or use a video or photo instead.
        </p>
      )}
      {voice === "unsupported" && (
        <p role="alert" data-testid="voice-unsupported">
          Voice notes are not supported in this browser. Try a video or photo instead.
        </p>
      )}
      {error && (
        <p role="alert" data-testid="capture-error">
          {error}
        </p>
      )}
      <p className="hint">Stored on this device only (sample mode). Videos up to {mb(MAX_BYTES.video)}.</p>
      <Button variant="ghost" onClick={p.onClose} data-testid="capture-cancel">
        Cancel
      </Button>
    </div>
  );
}
