import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../auth/supabase.ts";
import { exchangeOnce, readAuthParams, scrubAuthUrl } from "../../auth/authUrl.ts";
import { NotSetUp } from "./NotSetUp.tsx";

/**
 * Email-confirmation and Google OAuth return (manual PKCE exchange; detectSessionInUrl is off).
 * Signs in ONLY with the fresh session from this code: no code, a provider error, a failed
 * exchange or no returned session is a failure, never a fallback to an older session.
 */
export function AuthCallback() {
  const nav = useNavigate();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    const { code, error } = readAuthParams();
    void (async () => {
      let ok = false;
      try {
        if (!error && code) {
          const r = await exchangeOnce(client, code);
          ok = !r.failed && r.session !== null;
        }
      } catch {
        ok = false;
      } finally {
        scrubAuthUrl(); // after the SDK used the URL; even on throws
      }
      if (!alive) return;
      if (ok) nav("/app", { replace: true });
      else setFailed(true);
    })();
    return () => {
      alive = false;
    };
  }, [nav]);

  if (!supabase) return <NotSetUp />;
  if (failed) {
    return (
      <div className="page stack" role="alert">
        <h1>We couldn’t sign you in</h1>
        <p>The link may have expired or already been used. Nothing was changed.</p>
        <p>
          <a href="/auth/sign-in">Back to sign in</a>
        </p>
      </div>
    );
  }
  return (
    <div className="page stack" role="status">
      <h1>Signing you in</h1>
    </div>
  );
}
