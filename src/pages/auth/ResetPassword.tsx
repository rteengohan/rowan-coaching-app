import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../auth/supabase.ts";
import { exchangeOnce, readAuthParams, scrubAuthUrl } from "../../auth/authUrl.ts";
import { Button, Field } from "../../ui/index.ts";
import { NotSetUp } from "./NotSetUp.tsx";

/**
 * Set a new password only after a fresh, successful RECOVERY exchange, for that exact account.
 * A regular sign-in code, an existing session, or a different account at submission is refused.
 */
export function ResetPassword() {
  const nav = useNavigate();
  const [recoveryUser, setRecoveryUser] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    const { code, error } = readAuthParams();
    void (async () => {
      let user: string | null = null;
      let text = "Open the reset link from your email to set a new password.";
      try {
        if (!error && code) {
          const r = await exchangeOnce(client, code);
          if (!r.failed && r.session && r.user && r.redirectType === "recovery") user = r.user.id;
          else text = "This link can’t be used to reset a password. Request a new reset link.";
        } else if (error) {
          text = "This reset link has expired or was already used. Request a new one.";
        }
      } catch {
        text = "This reset link has expired or was already used. Request a new one.";
      } finally {
        scrubAuthUrl(); // drop the code and any error, even on throws
      }
      if (!alive) return;
      setRecoveryUser(user);
      if (!user) setMsg(text);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!supabase) return <NotSetUp />;
  const client = supabase;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!recoveryUser) return;
    setBusy(true);
    setMsg("");
    try {
      // Re-check right before changing anything: the same account must still be signed in.
      const { data } = await client.auth.getSession();
      if (!data.session || data.session.user.id !== recoveryUser) {
        setRecoveryUser(null);
        setMsg("Your sign-in changed, so the password wasn’t changed. Open the reset link again.");
        return;
      }
      const { error } = await client.auth.updateUser({ password });
      if (error) setMsg("We couldn’t update the password. Try a different one.");
      else nav("/app", { replace: true });
    } catch {
      setMsg("Couldn’t reach sign-in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page stack">
      <h1>Choose a new password</h1>
      {msg ? <p role="alert">{msg}</p> : null}
      {recoveryUser ? (
        <form className="stack" onSubmit={(e) => void submit(e)}>
          <Field label="New password" hint="At least 8 characters.">
            <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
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
