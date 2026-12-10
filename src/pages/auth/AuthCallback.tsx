import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../auth/supabase.ts";
import { NotSetUp } from "./NotSetUp.tsx";

/** Handles the email-confirmation and Google OAuth return (PKCE code exchange). */
export function AuthCallback() {
  const nav = useNavigate();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!supabase || ran.current) return;
    ran.current = true; // a PKCE code is single-use
    const client = supabase;
    void (async () => {
      try {
        const code = new URL(window.location.href).searchParams.get("code");
        if (code) {
          const { error } = await client.auth.exchangeCodeForSession(code);
          window.history.replaceState(null, "", window.location.pathname); // single-use code (review N3)
          if (error) throw error;
        }
        const { data } = await client.auth.getSession();
        if (data.session) nav("/app", { replace: true });
        else setFailed(true);
      } catch {
        setFailed(true);
      }
    })();
  }, [nav]);

  if (!supabase) return <NotSetUp />;
  if (failed) {
    return (
      <div className="page stack" role="alert">
        <h1>We could not sign you in</h1>
        <p>The link may have expired or already been used.</p>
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
