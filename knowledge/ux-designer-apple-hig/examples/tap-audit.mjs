// Worked example: audit a flow spec for tap count and target size.
// Run: node knowledge/ux-designer-apple-hig/examples/tap-audit.mjs
const flows = {
  "capture video, save for call": [{ el: "Ask Rowan", h: 56 }, { el: "Video", h: 48 }, { el: "Save for our call", h: 48 }],
  "capture text, send now (draft v0)": [{ el: "Ask Rowan", h: 56 }, { el: "Text", h: 48 }, { el: "Keyboard Done", h: 44 }, { el: "Send now", h: 32 }],
};
for (const [name, steps] of Object.entries(flows)) {
  const small = steps.filter(s => s.h < 44).map(s => `${s.el} (${s.h}px)`);
  console.log(`${name}: ${steps.length} taps ${steps.length <= 3 ? "OK" : "OVER LIMIT (≤3)"}; ${small.length ? "small targets: " + small.join(", ") : "targets ≥44px OK"}`);
}
