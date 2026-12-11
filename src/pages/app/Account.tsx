import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider.tsx";
import { Button, StatusBadge } from "../../ui/index.ts";

export function Account() {
  const auth = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function out(): Promise<void> {
    setBusy(true);
    setError(false);
    try {
      await auth.signOut();
      nav("/", { replace: true });
    } catch {
      setError(true); // stay here: the session may still be active
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page stack">
      <h1>Your account</h1>
      <p className="muted">
        Your own signed-in account, separate from the sample week. <StatusBadge label="Live" />
      </p>
      <p>Signed in as {auth.email ?? "your account"}</p>
      {error ? (
        <p role="alert">Sign-out didn’t finish, so you’re still signed in on this device. Check your connection and try again.</p>
      ) : null}
      <Button variant="secondary" onClick={() => void out()} disabled={busy}>
        {error ? "Try signing out again" : "Sign out"}
      </Button>
      <p>
        <a href="/app">Back to your training</a>
      </p>
    </div>
  );
}
