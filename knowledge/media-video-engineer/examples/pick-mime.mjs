// Worked example: choose a recording MIME type from what the browser supports.
// Browsers are simulated here; in the app, pass MediaRecorder.isTypeSupported.
// Run: node knowledge/media-video-engineer/examples/pick-mime.mjs
const PREFS = { video: ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"],
                audio: ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"] };
export const pickMime = (kind, isSupported) => PREFS[kind].find(isSupported) ?? null;
const browsers = {   // simulated support lists (Safari records MP4/H.264/AAC per WebKit; Chromium prefers WebM)
  "Safari iOS (simulated)": t => t.startsWith("video/mp4") || t === "audio/mp4",
  "Chrome Android (simulated)": t => t.includes("webm"),
  "Old browser (simulated)": () => false,
};
for (const [b, sup] of Object.entries(browsers))
  console.log(`${b}: video=${pickMime("video", sup) ?? "none → fall back to <input capture>"}, audio=${pickMime("audio", sup) ?? "none → text note only"}`);
