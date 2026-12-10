import type { StatusLabel } from "../domain/types.ts";

const STYLE: Record<StatusLabel, { cls: string; glyph: string }> = {
  Live: { cls: "badge--live", glyph: "●" }, // filled circle
  "Sandbox/Test": { cls: "badge--sandbox-test", glyph: "◆" }, // diamond
  "Needs account": { cls: "badge--needs-account", glyph: "○" }, // open circle
  "Needs device test": { cls: "badge--needs-device-test", glyph: "■" }, // square
  "Needs owner approval": { cls: "badge--needs-owner-approval", glyph: "▲" }, // triangle
};

export function StatusBadge(p: { label: StatusLabel }) {
  const s = STYLE[p.label];
  return (
    <span className={`badge ${s.cls}`}>
      <span className="badge__glyph" aria-hidden="true">
        {s.glyph}
      </span>
      <span>{p.label}</span>
    </span>
  );
}
