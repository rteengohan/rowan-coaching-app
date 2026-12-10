import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../auth/supabase.ts";
import { Button, Field } from "../../ui/index.ts";
import { NotSetUp } from "./NotSetUp.tsx";

/** Set a new password after following the recovery link (PKCE code, then updateUser). */
export function ResetPassword() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (!supabase || ran.current) return;
    ran.current = true;
    const client = supabase;
    void (async () => {
      try {
        // Only a fresh recovery code unlocks the form. An existing session alone does not, so
        // an unattended signed-in device cannot be used to change the password (review N2).
        const code = new URL(window.location.href).searchParams.get("code");
        if (!code) {
          setMsg("Open the reset link from your email to set a new password.");
          return;
        }
        const { error } = await client.auth.exchangeCodeForSession(code);
        // The code is single-use: drop it from the address bar either way (review N3).
        window.history.replaceState(null, "", window.location.pathname);
        if (error) throw error;
        setReady(true);
      } catch {
        setMsg("This reset link has expired or was already used. Request a new one.");
      }
    })();
  }, []);

  if (!supabase) return <NotSetUp />;
  const client = supabase;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) setMsg("We could not update the password. Try a different one.");
      else nav("/app", { replace: true });
    } catch {
      setMsg("Could not reach sign-in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page stack">
      <h1>Choose a new password</h1>
      {msg ? <p role="alert">{msg}</p> : null}
      {ready ? (
        <form className="stack" onSubmit={(e) => void submit(e)}>
          <Field label="New password" hint="At least 8 characters.">
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="primary" block disabled={busy}>
            Save password
          </Button>
        </form>
      ) : (
        <p>
          <a href="/auth/recover">Request a new reset link</a>
        </p>
      )}
    </div>
  );
}
