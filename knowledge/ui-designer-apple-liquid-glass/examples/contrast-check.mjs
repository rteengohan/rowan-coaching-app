// Worked example: WCAG contrast of text on glass, composited over the worst-case backdrop.
// Run: node knowledge/ui-designer-apple-liquid-glass/examples/contrast-check.mjs
import fs from "node:fs";
const t = JSON.parse(fs.readFileSync(new URL("./tokens.json", import.meta.url), "utf8"));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgba = s => { const m = s.match(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/); return [[+m[1], +m[2], +m[3]], +m[4]]; };
const over = ([c, a], bg) => c.map((v, i) => Math.round(v * a + bg[i] * (1 - a)));
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rows = [
  ["dark: primary text on glass", t.color["text.primary.dark"], over(rgba(t.glass["tint.dark"]), hex(t.glass["worstBackdrop.dark"]))],
  ["dark: secondary text on glass", t.color["text.secondary.dark"], over(rgba(t.glass["tint.dark"]), hex(t.glass["worstBackdrop.dark"]))],
  ["light: primary text on glass", t.color["text.primary.light"], over(rgba(t.glass["tint.light"]), hex(t.glass["worstBackdrop.light"]))],
  ["accent button label", t.color["accent.onAccent"], hex(t.color.accent)],
];
for (const [label, fg, bg] of rows) { const r = ratio(hex(fg), bg); console.log(`${label.padEnd(32)} ${r.toFixed(2)}:1  ${r >= 4.5 ? "PASS (≥4.5)" : "FAIL → use solid fallback"}`); }
