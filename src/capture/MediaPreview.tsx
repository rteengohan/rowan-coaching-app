import { useEffect, useState } from "react";
import type { JSX } from "react";
import { getMediaUrl, SAMPLE_CLIP_REF, SAMPLE_POSTER_URL } from "./media-store.ts";

export type PreviewKind = "video" | "photo" | "voice";

type LoadState = { status: "loading" } | { status: "missing" } | { status: "ready"; url: string };

export function MediaPreview(p: { mediaRef: string; kind: PreviewKind; label: string }): JSX.Element {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    getMediaUrl(p.mediaRef).then(
      (url) => {
        if (!cancelled) setState(url ? { status: "ready", url } : { status: "missing" });
      },
      () => {
        if (!cancelled) setState({ status: "missing" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [p.mediaRef]);

  if (state.status === "loading") {
    return (
      <p role="status" data-testid="media-loading">
        Loading preview…
      </p>
    );
  }
  if (state.status === "missing") {
    return (
      <p role="status" data-testid="media-missing">
        This clip is no longer on this device.
      </p>
    );
  }
  if (p.kind === "photo") {
    return <img src={state.url} alt={p.label} style={{ maxWidth: "100%", borderRadius: 12 }} />;
  }
  if (p.kind === "voice") {
    return <audio src={state.url} controls preload="metadata" aria-label={p.label} style={{ width: "100%" }} />;
  }
  return (
    <video
      src={state.url}
      controls
      playsInline
      preload="metadata"
      poster={p.mediaRef === SAMPLE_CLIP_REF ? SAMPLE_POSTER_URL : undefined}
      aria-label={p.label}
      style={{ width: "100%", maxHeight: "50vh", borderRadius: 12, background: "#000" }}
    />
  );
}
