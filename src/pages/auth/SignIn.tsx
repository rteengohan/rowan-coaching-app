import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../auth/supabase.ts";
import { Button, Field } from "../../ui/index.ts";
import { NotSetUp } from "./NotSetUp.tsx";

export function SignIn() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (!supabase) return <NotSetUp />;
  const client = supabase;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const { error } = await client.auth.signInWithPassword({ email, password });
      // Generic text: never reveal which accounts exist.
      if (error) setMsg("Email or password is incorrect.");
      else nav("/app", { replace: true });
    } catch {
      setMsg("Could not reach sign-in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function google(): Promise<void> {
    setMsg("");
    try {
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setMsg("Google sign-in is not available right now.");
    } catch {
      setMsg("Google sign-in is not available right now.");
    }
  }

  return (
    <div className="page stack">
      <h1>Sign in</h1>
      <p>
        Sign in to your own client account to see your training. Coaches and developers use the same sign-in; their
        extra access comes from roles Rowan sets up, never from anything chosen here.
      </p>
      <p className="muted">
        Just exploring? <a href="/demo/today">Try the sample week</a> (no account needed).
      </p>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <Field label="Email">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {msg ? <p role="alert">{msg}</p> : null}
        <Button type="submit" variant="primary" block disabled={busy}>
          Sign in
        </Button>
      </form>
      <Button block onClick={() => void google()}>
        Continue with Google
      </Button>
      <p>
        <a href="/auth/recover">Forgot your password?</a> · <a href="/auth/sign-up">Create an account</a>
      </p>
    </div>
  );
}
