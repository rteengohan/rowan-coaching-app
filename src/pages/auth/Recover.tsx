import { useState, type FormEvent } from "react";
import { supabase } from "../../auth/supabase.ts";
import { Button, Field } from "../../ui/index.ts";
import { NotSetUp } from "./NotSetUp.tsx";

export function Recover() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!supabase) return <NotSetUp />;
  const client = supabase;

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    try {
      await client.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/reset` });
    } catch {
      // Same message either way: never reveal whether the account exists.
    } finally {
      setBusy(false);
      setSent(true);
    }
  }

  if (sent) {
    return (
      <div className="page stack" role="status">
        <h1>Check your email</h1>
        <p>If an account exists for that address, we sent a link to reset the password.</p>
      </div>
    );
  }
  return (
    <div className="page stack">
      <h1>Recover password</h1>
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <Field label="Email">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" block disabled={busy}>
          Send reset link
        </Button>
      </form>
      <p>
        <a href="/auth/sign-in">Back to sign in</a>
      </p>
    </div>
  );
}
