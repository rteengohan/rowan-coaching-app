# Media capture: photo, form video, voice note

*Checked 2026-12-10 · Sources: [MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [isTypeSupported](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static), [WebKit MediaRecorder](https://webkit.org/blog/11353/mediarecorder-api/), [Supabase resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads)*

- **Photo or video, fastest path:** `<input type="file" accept="image/*,video/*" capture="environment">` opens the native camera. Without `capture`, the same input attaches existing media.
- **Voice note:** `getUserMedia({audio:true})` plus `MediaRecorder`. It's supported on Safari iOS 14.1+ and Chrome. **Safari records MP4 (H.264/AAC), while Chromium prefers WebM**, so pick the type with `MediaRecorder.isTypeSupported()` and store the actual `mimeType`.
- **Caps:** form clips up to about 60 s and a configurable size cap, checked before upload. Show the size and length in the preview.
- **Draft → preview → retake / remove → send:** the Blob sits in the IndexedDB outbox until the server confirms it.
- **Upload:** use Supabase TUS resumable upload to `media/{client_id}/{item_uuid}/…`. Retrying the same UUID resumes or no-ops, and never duplicates.
- **Privacy:** strip photo location metadata where feasible. The media stays private, with signed URLs for playback.
- **Demo:** fictional sample clips are bundled. "Capture" picks from them, so no camera is needed.
