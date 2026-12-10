// Generates the ORIGINAL synthetic sample clip: an abstract stick figure doing squats.
// Renders frames on a canvas in headless Chromium (Playwright), encodes with ffmpeg (VP8/WebM).
// Run: node scripts/make-sample-clip.mjs   (needs ffmpeg on PATH and Playwright Chromium)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const W = 480, H = 270, FPS = 15, SECONDS = 5, FRAMES = FPS * SECONDS;
const outDir = new URL("../public/media/", import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "sample-clip-"));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(`<canvas id="c" width="${W}" height="${H}"></canvas>`);
await page.evaluate(() => {
  window.draw = (t) => {
    const c = document.getElementById("c"), g = c.getContext("2d");
    g.fillStyle = "#16324f"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#1f4468"; g.fillRect(0, 235, c.width, 35);          // floor
    // two squats in the clip: depth 0 (standing) .. 1 (bottom)
    const depth = 0.5 - 0.5 * Math.cos(t * Math.PI * 4);
    const cx = 240, footY = 235, thigh = 45, shin = 45, torso = 48;
    const hipDrop = depth * 38, hipBack = depth * 32;
    const hip = { x: cx - hipBack, y: footY - shin - thigh + hipDrop * 1.0 + 0 };
    const knee = { x: cx + 8 + depth * 22, y: footY - shin + depth * 6 };
    const lean = depth * 0.55;
    const shoulder = { x: hip.x + Math.sin(lean) * torso, y: hip.y - Math.cos(lean) * torso };
    const head = { x: shoulder.x + Math.sin(lean) * 16, y: shoulder.y - Math.cos(lean) * 16 };
    const foot = { x: cx + 10, y: footY };
    g.strokeStyle = "#ffd166"; g.lineWidth = 7; g.lineCap = "round"; g.lineJoin = "round";
    const line = (...pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); };
    line(foot, knee, hip, shoulder);
    const hand = { x: shoulder.x + 34 + depth * 10, y: shoulder.y + 8 - depth * 4 };   // arms forward
    line(shoulder, hand);
    g.beginPath(); g.arc(head.x, head.y, 12, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#ffffff"; g.font = "600 20px 'Inter', 'DejaVu Sans', sans-serif"; g.textAlign = "center";
    g.fillText("Sample form clip (fictional)", 240, 36);
    g.font = "14px 'Inter', 'DejaVu Sans', sans-serif"; g.fillStyle = "#cfe3f5";
    g.fillText("Bodyweight squat · abstract figure, no real person", 240, 58);
  };
});
for (let i = 0; i < FRAMES; i++) {
  await page.evaluate((t) => window.draw(t), i / FRAMES);
  const png = await page.locator("#c").screenshot({ type: "png" });
  writeFileSync(join(tmp, `f${String(i).padStart(4, "0")}.png`), png);
  if (i === 0) writeFileSync(join(outDir, "sample-form-poster.png"), png);
}
await browser.close();

execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(tmp, "f%04d.png"),
  "-c:v", "libvpx", "-b:v", "180k", "-crf", "30", "-pix_fmt", "yuv420p", "-an", join(outDir, "sample-form-clip.webm")]);
rmSync(tmp, { recursive: true, force: true });
console.log("wrote sample-form-clip.webm and sample-form-poster.png in", outDir);
