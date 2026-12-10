// Renders public/icons/*.png from Sable's SVGs using the preinstalled Playwright Chromium.
// Usage: node scripts/make-icons.mjs
// Source SVGs: public/icons/icon.svg (any) and icon-maskable.svg (maskable, full-bleed).
// Falls back to public/icons/placeholder.svg if Sable's files are missing.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const pick = (...names) => names.map((n) => join(dir, n)).find((p) => existsSync(p));
const any = pick("icon.svg", "placeholder.svg");
const maskable = pick("icon-maskable.svg", "icon.svg", "placeholder.svg");
if (!any || !maskable) throw new Error("No source SVG found in public/icons");

const jobs = [
  { out: "icon-192.png", size: 192, svg: any },
  { out: "icon-512.png", size: 512, svg: any },
  { out: "icon-maskable-512.png", size: 512, svg: maskable },
  { out: "apple-touch-icon.png", size: 180, svg: maskable }, // iOS rounds corners itself and dislikes transparency
];

const opts = {};
if (process.env.PW_CHROMIUM) opts.executablePath = process.env.PW_CHROMIUM;
const browser = await chromium.launch(opts);
try {
  for (const j of jobs) {
    const svg = readFileSync(j.svg, "utf8");
    const page = await browser.newPage({ viewport: { width: j.size, height: j.size }, deviceScaleFactor: 1 });
    const body = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent}svg,img{display:block;width:${j.size}px;height:${j.size}px}</style>${svg}`;
    await page.setContent(body);
    const png = await page.screenshot({ type: "png", omitBackground: j.out !== "apple-touch-icon.png" });
    writeFileSync(join(dir, j.out), png);
    await page.close();
    console.log(`${j.out}  ${j.size}x${j.size}  from ${j.svg.split("/").pop()}`);
  }
} finally {
  await browser.close();
}
