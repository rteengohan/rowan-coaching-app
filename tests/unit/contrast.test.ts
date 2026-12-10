import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");

/** Returns the text between the braces of the first block whose header starts at `header`. */
function extractBlock(source: string, header: string, from = 0): string {
  const start = source.indexOf(header, from);
  if (start < 0) throw new Error(`Block not found: ${header}`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`Unclosed block: ${header}`);
}

function declarations(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = m[1];
    const value = m[2];
    if (name !== undefined && value !== undefined) out[name] = value.trim();
  }
  return out;
}

const light = declarations(extractBlock(css, ":root {"));
const dark = declarations(extractBlock(css, ':root[data-theme="dark"] {'));
const darkMedia = declarations(
  extractBlock(css, ':root:not([data-theme="light"]) {', css.indexOf("@media (prefers-color-scheme: dark)")),
);

type Rgb = readonly [number, number, number];

function hex(theme: Record<string, string>, name: string): Rgb {
  const v = theme[name];
  const m = v === undefined ? null : /^#([0-9a-f]{6})$/i.exec(v);
  if (!m || m[1] === undefined) throw new Error(`${name} must be a 6-digit hex, got ${String(v)}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
function luminance(c: Rgb): number {
  return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
}
function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Parses `rgb(r g b / a)` and composites it over an opaque backdrop. */
function composite(theme: Record<string, string>, name: string, backdrop: Rgb): Rgb {
  const v = theme[name] ?? "";
  const m = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\s*\)$/.exec(v);
  if (!m) throw new Error(`${name} must be rgb(r g b / a), got ${v}`);
  const [r, g, b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const mix = (top: number, under: number) => top * a + under * (1 - a);
  return [mix(r, backdrop[0]), mix(g, backdrop[1]), mix(b, backdrop[2])];
}

const themes: [string, Record<string, string>][] = [
  ["light", light],
  ["dark", dark],
];

describe("tokens.css structure", () => {
  it("dark via prefers-color-scheme matches the [data-theme=dark] override", () => {
    expect(Object.keys(darkMedia).length).toBeGreaterThan(10);
    for (const [k, v] of Object.entries(darkMedia)) {
      if (k === "--color-scheme") continue;
      expect(dark[k], k).toBe(v);
    }
    for (const k of Object.keys(dark)) expect(darkMedia[k], k).toBeDefined();
  });

  it("keeps the 44px touch target token", () => {
    expect(light["--target"]).toBe("44px");
  });
});

describe.each(themes)("contrast: %s theme", (_name, t) => {
  const bg = () => hex(t, "--c-bg");
  const surface = () => hex(t, "--c-surface");

  it("text on bg and on surface is at least 4.5:1", () => {
    expect(ratio(hex(t, "--c-text"), bg())).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-text"), surface())).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-text"), hex(t, "--c-surface-2"))).toBeGreaterThanOrEqual(4.5);
  });

  it("muted text on bg, surface and surface-2 is at least 4.5:1", () => {
    const muted = hex(t, "--c-muted");
    expect(ratio(muted, bg())).toBeGreaterThanOrEqual(4.5);
    expect(ratio(muted, surface())).toBeGreaterThanOrEqual(4.5);
    expect(ratio(muted, hex(t, "--c-surface-2"))).toBeGreaterThanOrEqual(4.5);
  });

  it("button labels on primary and danger are at least 4.5:1", () => {
    expect(ratio(hex(t, "--c-on-primary"), hex(t, "--c-primary"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-on-danger"), hex(t, "--c-danger"))).toBeGreaterThanOrEqual(4.5);
  });

  it("links are at least 4.5:1 on bg and surface", () => {
    expect(ratio(hex(t, "--c-link"), bg())).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-link"), surface())).toBeGreaterThanOrEqual(4.5);
  });

  it("focus ring and control borders are at least 3:1 on bg and surface", () => {
    for (const name of ["--c-focus", "--c-border"]) {
      expect(ratio(hex(t, name), bg()), `${name} on bg`).toBeGreaterThanOrEqual(3);
      expect(ratio(hex(t, name), surface()), `${name} on surface`).toBeGreaterThanOrEqual(3);
    }
  });

  it("primary fill is at least 3:1 against bg (UI component boundary)", () => {
    expect(ratio(hex(t, "--c-primary"), bg())).toBeGreaterThanOrEqual(3);
  });

  it("notice and error bars (primary, danger) and the active-link bar are at least 3:1 on surface-2 and surface", () => {
    for (const name of ["--c-primary", "--c-danger"]) {
      expect(ratio(hex(t, name), hex(t, "--c-surface-2")), `${name} on surface-2`).toBeGreaterThanOrEqual(3);
      expect(ratio(hex(t, name), surface()), `${name} on surface`).toBeGreaterThanOrEqual(3);
    }
  });

  it("segmented, stepper and tab bar text sits on tested surfaces (text and muted on surface-2 and the page wash)", () => {
    // app.css paints these on --c-surface, --c-surface-2 and the --c-surface-2 -> --c-bg gradient.
    for (const bgName of ["--c-surface", "--c-surface-2", "--c-bg"]) {
      expect(ratio(hex(t, "--c-text"), hex(t, bgName)), `text on ${bgName}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(hex(t, "--c-muted"), hex(t, bgName)), `muted on ${bgName}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(hex(t, "--c-link"), hex(t, bgName)), `link on ${bgName}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("solid glass fallback keeps text and muted text legible", () => {
    const solid = hex(t, "--glass-solid");
    expect(ratio(hex(t, "--c-text"), solid)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-muted"), solid)).toBeGreaterThanOrEqual(4.5);
  });

  // Mira's overhaul (2026-12-10): the charcoal "ink" focal panel, its inner rows, and the success bar.
  it("ink panel text, muted text, accent and inner rows are legible (4.5:1)", () => {
    for (const panel of ["--c-ink", "--c-ink-2"]) {
      for (const fg of ["--c-on-ink", "--c-on-ink-muted", "--c-accent-on-ink"]) {
        expect(ratio(hex(t, fg), hex(t, panel)), `${fg} on ${panel}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("primary buttons on ink use the accent fill with an ink label (4.5:1) and stand out from the panel (3:1)", () => {
    expect(ratio(hex(t, "--c-ink"), hex(t, "--c-accent-on-ink"))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-accent-on-ink"), hex(t, "--c-ink"))).toBeGreaterThanOrEqual(3);
  });

  it("focus ring on ink and ink panel lines are visible (3:1 for the ring)", () => {
    expect(ratio(hex(t, "--c-focus-on-ink"), hex(t, "--c-ink"))).toBeGreaterThanOrEqual(3);
    expect(ratio(hex(t, "--c-focus-on-ink"), hex(t, "--c-ink-2"))).toBeGreaterThanOrEqual(3);
  });

  it("success bar is at least 3:1 on surface-2 and surface", () => {
    expect(ratio(hex(t, "--c-success"), hex(t, "--c-surface-2"))).toBeGreaterThanOrEqual(3);
    expect(ratio(hex(t, "--c-success"), surface())).toBeGreaterThanOrEqual(3);
  });

  it("glass tint over the worst-case backdrop keeps text and muted text legible", () => {
    const glass = composite(t, "--glass-tint", hex(t, "--c-backdrop-worst"));
    expect(ratio(hex(t, "--c-text"), glass)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-muted"), glass)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hex(t, "--c-link"), glass)).toBeGreaterThanOrEqual(4.5);
  });
});
