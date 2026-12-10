/*
 * Home. Wave 1, owner: Wren. Visual overhaul: Mira (2026-12-10).
 * One value statement, ONE primary action ("Try a sample week") and one focal visual: a real
 * sample-session preview built from the seed workout and the bundled sample clip (no stock
 * dashboard, no fake numbers). Benefits follow; the honest-status labels sit at the bottom.
 */
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.tsx";
import { Button, Card, StatusBadge } from "../ui/index.ts";
import { useDemo } from "../demo/useDemo.ts";
import { seedWeek } from "../demo/seed.ts";
import { MediaPreview } from "../capture/MediaPreview.tsx";
import { SAMPLE_CLIP_REF } from "../capture/media-store.ts";
import { copy } from "../copy/strings.ts";
import { ActionError, useAsyncAction } from "../app/demo-helpers.tsx";

/** The focal visual: the first exercise of the sample week, its sets, its cue and the clip. */
function SessionPreview() {
  const { workout } = seedWeek;
  const exercise = workout.exercises[0];
  if (!exercise) return null;
  const detail = [exercise.load, exercise.effort].filter(Boolean).join(" · ");
  const cue = copy.today.cues[exercise.name] ?? exercise.notes ?? "";
  const sets = Array.from({ length: exercise.sets }, (_, i) => i + 1);

  return (
    <section className="session-preview ink" aria-labelledby="preview-title">
      <div className="session-preview__head">
        <p className="eyebrow ink__eyebrow">
          {copy.home.previewEyebrow} · {workout.title}
        </p>
        <h2 id="preview-title" className="session-preview__name">
          {exercise.name}
        </h2>
        <p className="rx">
          <span className="rx__stat" aria-hidden="true">
            {exercise.sets} × {exercise.reps}
          </span>
          <span className="visually-hidden">{copy.today.exerciseSummary(exercise.sets, exercise.reps, exercise.load)}</span>
          {detail ? <span className="rx__detail">{detail}</span> : null}
        </p>
      </div>

      <div className="clip clip--ink">
        <MediaPreview mediaRef={SAMPLE_CLIP_REF} kind="video" label={copy.home.previewClipCaption} />
        <p className="clip__caption">{copy.home.previewClipCaption}</p>
      </div>

      <ol className="set-card" aria-label={copy.today.setGroupLabel(exercise.name)}>
        {sets.map((n) => (
          <li key={n} className="set-card__row">
            <span className="set-card__label">{copy.home.previewSetLabel(n)}</span>
            <span className="set-card__value">
              {exercise.load ? `${exercise.load} × ${exercise.reps}` : exercise.reps}
            </span>
          </li>
        ))}
      </ol>

      {cue ? (
        <div className="cue">
          <p className="cue__label">{copy.home.previewCueLabel}</p>
          <p className="cue__text">{cue}</p>
        </div>
      ) : null}
    </section>
  );
}

export function Home() {
  const { store } = useDemo();
  const navigate = useNavigate();
  const start = useAsyncAction();
  const auth = useAuth();
  const installed = new URLSearchParams(useLocation().search).get("source")==="pwa";
  if (installed && auth.status==="loading") return <p className="page" role="status">Opening your calendar…</p>;
  if (installed && auth.status==="signed_in" && auth.userId) return <Navigate to="/app" replace/>;
  if (installed && auth.status==="signed_out") return <Navigate to="/auth/sign-in" replace/>;

  return (
    <div className="page home">
      <section className="hero" aria-labelledby="home-title">
        <div className="hero__copy stack">
          <p className="eyebrow hero__eyebrow">{copy.home.eyebrow}</p>
          <h1 id="home-title" className="hero__title">
            {copy.home.title}
          </h1>
          <p className="lede">{copy.home.lede}</p>
          <div className="hero__actions stack">
            <p>{auth.status==="signed_in" ? <Link to="/app">My training</Link> : <Link to="/auth/sign-in">Sign in to my training</Link>} · <Link to="/demo/calendar">Try the calendar</Link></p>
            <Button
              type="button"
              variant="primary"
              data-testid="try-sample-week"
              disabled={start.busy}
              onClick={() =>
                void start.run(async () => {
                  await store.setRole("client");
                  navigate("/demo/today");
                }, copy.demoBar.switchFailed)
              }
            >
              {copy.home.primary}
            </Button>
            <p className="muted hero__hint">{copy.home.primaryHint}</p>
            <ActionError message={start.error} onRetry={() => void start.retry()} busy={start.busy} />
            <p>
              <Link to="/how-it-works">{copy.home.secondary}</Link>
            </p>
          </div>
        </div>
        <SessionPreview />
      </section>

      <section aria-labelledby="home-benefits" className="benefits-block stack">
        <h2 id="home-benefits">{copy.home.benefitsTitle}</h2>
        <ol className="benefits">
          {copy.home.benefits.map((b) => (
            <li key={b.title}>
              <strong>{b.title}</strong>
              <p>{b.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <Card title={copy.home.honestyTitle} className="honesty stack">
        <ul className="stack">
          {copy.home.honesty.map((row) => (
            <li key={row.name} className="cluster">
              <span>{row.name}</span>
              <StatusBadge label={row.label} />
              <span className="muted">{row.detail}</span>
            </li>
          ))}
        </ul>
        <p>
          <Link to="/how-it-works">{copy.home.statusLink}</Link>
        </p>
      </Card>
    </div>
  );
}
