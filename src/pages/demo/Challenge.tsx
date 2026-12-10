import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { ActionError, useAsyncAction } from "../../app/demo-helpers.tsx";
import { useDemo } from "../../demo/useDemo.ts";
import type { DemoStore } from "../../demo/store-contract.ts";
import { DEMO_CLIENT_ID, seedWeek } from "../../demo/seed.ts";
import { dateIn } from "../../copy/strings.ts";
import {
  CHALLENGE_REWARD,
  REWARD_POINTS,
  CoachingRuleError,
  assertCreditable,
  challengeDayId,
  challengeScore,
  leaderboard,
} from "../../domain/coaching.ts";
import type { IsoDate } from "../../domain/types.ts";

/** Opt-in consistency challenge: transparent points, a non-cash reward earned once, optional aliases-only leaderboard. */

const copy = {
  title: "Consistency challenge",
  rules: [
    "1 point for each day you check off, in your own time zone.",
    "Only today and earlier days count. Future days can't be checked off.",
    `Reach ${REWARD_POINTS} points to earn the reward once: ${CHALLENGE_REWARD}.`,
    "No entry fee, no cash prizes and no automatic discounts.",
  ],
  joinTitle: "Join if you'd like to",
  alias: "Name to show on the leaderboard",
  aliasHint: "Use a nickname. The leaderboard shows only your nickname and points.",
  showOnBoard: "Show my alias and points on the group leaderboard (optional)",
  join: "Join the challenge",
  myDays: "Your days",
  notYet: "Not yet",
  done: "Done",
  points: (n: number) => `${n} of ${REWARD_POINTS} points`,
  claim: "Claim your reward",
  earned: (when: string) => `Reward earned on ${when}: ${CHALLENGE_REWARD}. Bring it up on your call with Coach Rowan.`,
  boardTitle: "Group leaderboard (aliases only)",
  boardOff: "You're not on the leaderboard. Other clients don't see your days.",
  leave: "Hide me from the leaderboard",
  showMe: "Show me on the leaderboard",
  weekTitle: "Questions during the week",
  failed: "That didn't save. Try again.",
  sample: "Sample week: fictional people, saved in this browser on this device.",
};

function days(start: IsoDate, end: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  const d = new Date(`${start}T12:00:00Z`);
  while (true) {
    const iso = d.toISOString().slice(0, 10);
    if (iso > end) break;
    out.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function Challenge(p: { store?: DemoStore } = {}) {
  const { state, store } = useDemo(p.store);
  const [alias, setAlias] = useState("Steady Fox");
  const [onBoard, setOnBoard] = useState(false);
  const [error, setError] = useState("");
  const action = useAsyncAction();
  if (!state) return <div className="page stack"><h1>{copy.title}</h1></div>;

  const { challenge, client } = seedWeek;
  const today = dateIn(new Date(), client.tz);
  const me = state.challengeEnrollments.find((e) => e.clientId === DEMO_CLIENT_ID && e.challengeId === challenge.id);
  const mine = state.challengeCheckins.filter((c) => c.clientId === DEMO_CLIENT_ID && c.challengeId === challenge.id);
  const doneDays = new Set(mine.filter((c) => c.done && c.day <= today).map((c) => c.day));
  const score = challengeScore(state.challengeCheckins, DEMO_CLIENT_ID, challenge.id, today, challenge.startDate, challenge.endDate);
  const reward = state.rewards.find((r) => r.clientId === DEMO_CLIENT_ID && r.challengeId === challenge.id);
  const board = leaderboard(state.challengeEnrollments, state.challengeCheckins, challenge.id, today, challenge.startDate, challenge.endDate);

  function toggle(day: IsoDate) {
    setError("");
    try {
      assertCreditable(day, today, challenge.startDate, challenge.endDate);
    } catch (e) {
      setError(e instanceof CoachingRuleError ? e.message : copy.failed);
      return;
    }
    const done = !doneDays.has(day);
    return action.run(async () => {
      // Clear any earlier record for this day (client-scoped), then write the new state once.
      for (const c of mine.filter((c) => c.day === day)) await store.remove("challengeCheckins", c.id);
      await store.upsert("challengeCheckins", { id: challengeDayId(DEMO_CLIENT_ID, challenge.id, day), challengeId: challenge.id, day, done, clientId: DEMO_CLIENT_ID });
    }, copy.failed);
  }

  return (
    <div className="page stack">
      <header className="page-head">
        <h1>{copy.title}</h1>
        <p className="lede">{challenge.title}</p>
        <p className="muted">
          {copy.sample} <StatusBadge label="Sandbox/Test" />
        </p>
      </header>
      <Card title="How points work">
        <ul className="stack" data-testid="challenge-rules">
          {copy.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>

      {!me ? (
        <Card title={copy.joinTitle}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const a = alias.trim().slice(0, 24);
              if (!a) return;
              void action.run(async () => {
                await store.upsert("challengeEnrollments", {
                  id: `${DEMO_CLIENT_ID}:${challenge.id}`,
                  clientId: DEMO_CLIENT_ID,
                  challengeId: challenge.id,
                  alias: a,
                  leaderboard: onBoard,
                  joinedAt: new Date().toISOString(),
                });
              }, copy.failed);
            }}
          >
            <Field label={copy.alias} hint={copy.aliasHint}>
              <input data-testid="challenge-alias" maxLength={24} value={alias} onChange={(e) => setAlias(e.target.value)} />
            </Field>
            <label className="cluster check">
              <input type="checkbox" data-testid="challenge-board-optin" checked={onBoard} onChange={(e) => setOnBoard(e.target.checked)} />
              <span>{copy.showOnBoard}</span>
            </label>
            <Button type="submit" variant="primary" data-testid="challenge-join" disabled={action.busy}>
              {copy.join}
            </Button>
          </form>
        </Card>
      ) : (
        <>
          <Card title={copy.myDays}>
            <p data-testid="challenge-score">{copy.points(score)}</p>
            <ul className="cluster challenge-days">
              {days(challenge.startDate, challenge.endDate).map((d) => {
                const future = d > today;
                const done = doneDays.has(d);
                return (
                  <li key={d}>
                    <Button
                      type="button"
                      variant={done ? "primary" : "secondary"}
                      aria-pressed={done}
                      data-testid={`cc-day-${d}`}
                      disabled={future || action.busy}
                      onClick={() => void toggle(d)}
                    >
                      {d.slice(5)} · {future ? copy.notYet : done ? copy.done : "Check off"}
                    </Button>
                  </li>
                );
              })}
            </ul>
            {error ? <p className="inline-error" role="alert">{error}</p> : null}
            {reward ? (
              <p className="notice" data-testid="challenge-reward">{copy.earned(reward.earnedAt.slice(0, 10))}</p>
            ) : score >= REWARD_POINTS ? (
              <Button
                type="button"
                variant="primary"
                data-testid="challenge-claim"
                disabled={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await store.upsert("rewards", {
                      id: `${DEMO_CLIENT_ID}:${challenge.id}`,
                      clientId: DEMO_CLIENT_ID,
                      challengeId: challenge.id,
                      reward: CHALLENGE_REWARD,
                      earnedAt: new Date().toISOString(),
                    });
                  }, copy.failed)
                }
              >
                {copy.claim}
              </Button>
            ) : null}
            <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
          </Card>
          <Card title={copy.boardTitle}>
            {!me.leaderboard ? <p className="muted">{copy.boardOff}</p> : null}
            <ol className="stack" data-testid="challenge-board">
              {board.map((r) => (
                <li key={r.clientId} data-testid="board-row">
                  {r.alias}: {r.points} {r.points === 1 ? "point" : "points"}
                </li>
              ))}
            </ol>
            <Button
              type="button"
              variant="ghost"
              data-testid="challenge-board-toggle"
              onClick={() => void action.run(async () => { await store.upsert("challengeEnrollments", { ...me, leaderboard: !me.leaderboard }); }, copy.failed)}
            >
              {me.leaderboard ? copy.leave : copy.showMe}
            </Button>
          </Card>
        </>
      )}

      <Card title={copy.weekTitle}>
        <p>
          Stuck during the week? Use <Link to="/demo/today">Ask Rowan on Today</Link> for training, or{" "}
          <Link to="/demo/food">What Would Rowan Do? on Food</Link> for meals. Coach Rowan can reply on Today, and anything Coach Rowan flags joins your{" "}
          <Link to="/demo/agenda">call Agenda</Link>.
        </p>
      </Card>
    </div>
  );
}
