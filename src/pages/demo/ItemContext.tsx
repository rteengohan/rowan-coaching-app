import { contextLabel } from "../../domain/coaching.ts";
import type { CaptureContext } from "../../domain/types.ts";

/** What a shared item is about, exactly as the client shared it (shown to the coach and on the agenda). */
export function ItemContext(p: { context: CaptureContext | undefined; showQuestion?: boolean }) {
  const label = contextLabel(p.context);
  if (!label || !p.context) return null;
  const food = p.context.food;
  const n = food?.numbers;
  return (
    <div className="item-context stack" data-testid="item-about">
      <p>
        <strong>About:</strong> {label}
      </p>
      {food && p.showQuestion ? <p>{food.description}</p> : null}
      {n ? (
        <ul className="muted">
          <li>Daily target (set by the client): {n.targetKcal === null ? "not set" : `${n.targetKcal} kcal`}</li>
          <li>
            Logged today: {n.loggedKcal} kcal{n.estimatedEntries ? ` (includes ${n.estimatedEntries} estimated ${n.estimatedEntries === 1 ? "entry" : "entries"})` : ""}
            {n.unknownEntries > 0 ? `, plus ${n.unknownEntries} ${n.unknownEntries === 1 ? "entry" : "entries"} with unknown calories` : ""}
          </li>
          <li>
            {n.unknownEntries > 0 ? "Remaining: unknown until the missing calories are entered." :
              n.remainingKcal === null ? "Remaining: unknown (no target)" :
              n.remainingKcal < 0 ? `${n.estimatedEntries ? "About " : ""}${-n.remainingKcal} kcal above the target you entered` :
              `${n.estimatedEntries ? "Estimated remaining" : "Remaining"}: ${n.remainingKcal} kcal`}
          </li>
        </ul>
      ) : null}
    </div>
  );
}
