import { useState, type FormEvent } from "react";
import { supabase } from "../../auth/supabase.ts";
import { Button, Field } from "../../ui/index.ts";
import { NotSetUp } from "./NotSetUp.tsx";

export function SignUp() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!supabase) return <NotSetUp />;
  const client = supabase;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const { error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setMsg("We could not create that account. Check the details and try again.");
      else setSent(true);
    } catch {
      setMsg("Could not reach sign-up. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="page stack" role="status">
        <h1>Check your email</h1>
        <p>If this address can be used, we sent a confirmation link. Open it to finish creating your account.</p>
      </div>
    );
  }
  return (
    <div className="page stack">
      <h1>Create account</h1>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <Field label="Email">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {msg ? <p role="alert">{msg}</p> : null}
        <Button type="submit" variant="primary" block disabled={busy}>
          Create account
        </Button>
      </form>
      <p>
        <a href="/auth/sign-in">Already have an account? Sign in</a>
      </p>
    </div>
  );
}
