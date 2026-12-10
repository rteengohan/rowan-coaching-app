import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider.tsx";
import { Card, StatusBadge } from "../../ui/index.ts";

/**
 * Signed-in home. Roles are read from the caller's own profile row under RLS, so "verified"
 * here means Supabase returned that flag for this account. Real client coaching records are
 * not built yet: the coaching features run in the on-device sample week only.
 */
export function AppHome() {
  const auth = useAuth();
  const profile = auth.profile ?? null;
  const role = (on: boolean | undefined) => (on ? "Verified for this account" : "Not on this account");
  return (
    <div className="page stack">
      <h1>Developer access</h1>
      <Link to="/app">My training</Link>
      <p data-testid="signed-in-email">
        Signed in as {auth.email ?? "your account"} <StatusBadge label="Live" />
      </p>
      <Card title="Your roles">
        <ul className="stack">
          <li data-testid="badge-coach">
            Coach: {role(profile?.isCoach)} {profile?.isCoach ? <StatusBadge label="Live" /> : null}
          </li>
          <li data-testid="badge-developer">
            Developer (super admin): {role(profile?.isSuperAdmin)} {profile?.isSuperAdmin ? <StatusBadge label="Live" /> : null}
          </li>
        </ul>
        <p>The two roles are separate. Neither one shows you any client's items.</p>
      </Card>
      <Card title="Coaching features">
        <p data-testid="client-data-status">
          My training saves logs and media in this browser only. Client sync and real payments are off. The full weekly
          handoff runs in the <Link to="/demo/today">sample week</Link> with fictional data on this device only.{" "}
          <StatusBadge label="Sandbox/Test" />
        </p>
      </Card>
      <p>
        <Link to="/app/account">Account</Link>
        {profile?.isSuperAdmin ? (
          <>
            {" "}
            · <Link to="/agents">Agents console</Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
