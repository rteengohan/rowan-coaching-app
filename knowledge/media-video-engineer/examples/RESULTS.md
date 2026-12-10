# Example results — media-video-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/media-video-engineer/examples && node pick-mime.mjs`: PASS (exit 0)

```
Safari iOS (simulated): video=video/mp4;codecs=avc1,mp4a, audio=audio/mp4
Chrome Android (simulated): video=video/webm;codecs=vp9,opus, audio=audio/webm;codecs=opus
Old browser (simulated): video=none → fall back to <input capture>, audio=none → text note only
```

## `cd knowledge/media-video-engineer/examples && node upload-path.mjs`: PASS (exit 0)

```
media/demo-juniper/11111111-1111-4111-8111-111111111111/original.mp4
same path on retry: true
upload response 200: done
upload response 409: done
upload response 429: retry with backoff
upload response 503: retry with backoff
upload response 403: stop and show error
size cap check (60 MB demo cap): too large: ask to trim or retake
```

## Not run

| File | Why |
|---|---|
| `video-provider.ts.md` | TypeScript sketch; no app or video vendor account yet. |
