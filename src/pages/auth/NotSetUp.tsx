import { StatusBadge } from "../../ui/index.ts";

/** Calm notice shown on every auth page while no Supabase project is configured. */
export function NotSetUp() {
  return (
    <div className="page stack" data-testid="auth-not-set-up">
      <h1>Sign-in</h1>
      <p>
        <StatusBadge label="Needs account" />
      </p>
      <p>Sign-in is not set up yet (Needs account). Try the sample week instead.</p>
      <p>
        <a href="/demo/today">Try the sample week</a>
      </p>
    </div>
  );
}
