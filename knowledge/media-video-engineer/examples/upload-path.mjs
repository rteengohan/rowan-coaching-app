// Worked example: deterministic storage path and safe retry handling for uploads.
// Run: node knowledge/media-video-engineer/examples/upload-path.mjs
const ext = mime => ({ "video/mp4": "mp4", "video/webm": "webm", "audio/mp4": "m4a", "audio/webm": "weba", "image/jpeg": "jpg" })[mime.split(";")[0]] ?? "bin";
export const mediaPath = (clientId, itemId, mime) => `media/${clientId}/${itemId}/original.${ext(mime)}`;
const item = { client: "demo-juniper", id: "11111111-1111-4111-8111-111111111111", mime: "video/mp4" };
const p1 = mediaPath(item.client, item.id, item.mime), p2 = mediaPath(item.client, item.id, item.mime);
console.log(p1); console.log("same path on retry:", p1 === p2);
// Storage answers "already exists" (409-style) on a retried non-upsert upload: treat as success.
const classify = status => status === 200 || status === 409 ? "done" : (status === 429 || status >= 500 ? "retry with backoff" : "stop and show error");
for (const s of [200, 409, 429, 503, 403]) console.log(`upload response ${s}: ${classify(s)}`);
console.log("size cap check (60 MB demo cap):", (75 * 1024 * 1024) <= 60 * 1024 * 1024 ? "ok" : "too large: ask to trim or retake");
