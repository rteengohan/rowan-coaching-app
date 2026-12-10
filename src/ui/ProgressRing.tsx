export interface ProgressRingProps {
  /** 0..1 */
  value: number;
  label: string;
}

const R = 42;
const CIRC = 2 * Math.PI * R;

export function ProgressRing(p: ProgressRingProps) {
  const v = Number.isFinite(p.value) ? Math.min(1, Math.max(0, p.value)) : 0;
  const pct = Math.round(v * 100);
  return (
    <svg
      className="ring"
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${p.label}: ${pct}%`}
    >
      <circle className="ring__track" cx="50" cy="50" r={R} fill="none" strokeWidth="9" />
      <circle
        className="ring__bar"
        cx="50"
        cy="50"
        r={R}
        fill="none"
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={CIRC * (1 - v)}
        transform="rotate(-90 50 50)"
      />
      <text className="ring__text" x="50" y="50" textAnchor="middle" dominantBaseline="central">
        {pct}%
      </text>
    </svg>
  );
}
