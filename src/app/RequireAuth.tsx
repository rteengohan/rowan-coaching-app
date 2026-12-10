import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthProvider.tsx";

/*
 * Fails closed in every state except a verified signed-in user who has the required flag.
 * Never reads the demo Client/Coach switch. This is a UI convenience only: every server
 * function re-verifies the token and the profile (netlify/functions/_shared/auth.mts).
 */
export function RequireAuth(p: { children: ReactNode; requireSuperAdmin?: boolean; requireCoach?: boolean }) {
  const auth = useAuth();
  const needsFlag = p.requireSuperAdmin === true || p.requireCoach === true;

  let allowed = false;
  let message = "This area needs a signed-in account. The public demo works without one.";
  let heading = "Sign-in required (Needs account)";

  if (auth.status === "unconfigured") {
    message = "Sign-in is not set up yet. The public demo works without it.";
  } else if (auth.status === "loading") {
    heading = "Checking your sign-in";
    message = "One moment.";
  } else if (auth.status === "signed_in") {
    const profile = auth.profile ?? null;
    if (!auth.userId) {
      allowed = false;
    } else if (!needsFlag) {
      allowed = true;
    } else if (profile === null) {
      heading = "Not allowed";
      message = "We could not confirm your access.";
    } else {
      allowed =
        (p.requireSuperAdmin !== true || profile.isSuperAdmin === true) &&
        (p.requireCoach !== true || profile.isCoach === true);
      if (!allowed) {
        heading = "Not allowed";
        message = "Your account does not have access to this area.";
      }
    }
  }

  if (allowed) return <>{p.children}</>;
  return (
    <div className="page stack" role="alert" data-testid="auth-denied">
      <h1>{heading}</h1>
      <p>{message}</p>
      <p>
        <a href="/auth/sign-in">Sign in</a> · <a href="/demo/today">Try the sample week</a>
      </p>
    </div>
  );
}
