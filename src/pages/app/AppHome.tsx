import { useAuth } from "../../auth/AuthProvider.tsx";
import { Card, StatusBadge } from "../../ui/index.ts";

export function AppHome() {
  const auth = useAuth();
  const profile = auth.profile ?? null;
  return (
    <div className="page stack">
      <h1>Your coaching</h1>
      <p data-testid="signed-in-email">Signed in as {auth.email ?? "your account"}</p>
      <Card>
        <ul className="stack">
          <li data-testid="badge-coach">
            Coach: {profile?.isCoach ? "yes" : "no"} <StatusBadge label="Needs account" />
          </li>
          <li data-testid="badge-developer">
            Developer (super admin): {profile?.isSuperAdmin ? "yes" : "no"} <StatusBadge label="Needs account" />
          </li>
        </ul>
        <p>The two flags are separate. Neither one shows you any client's items.</p>
      </Card>
      <p>
        Real client data features are <StatusBadge label="Needs account" /> until the Supabase project is set up.
      </p>
      <p>
        <a href="/app/account">Account</a>
        {profile?.isSuperAdmin ? (
          <>
            {" "}
            · <a href="/agents">Agents console</a>
          </>
        ) : null}
      </p>
    </div>
  );
}
