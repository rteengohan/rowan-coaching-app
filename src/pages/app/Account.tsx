import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider.tsx";
import { Button } from "../../ui/index.ts";

export function Account() {
  const auth = useAuth();
  const nav = useNavigate();
  async function out(): Promise<void> {
    await auth.signOut();
    nav("/", { replace: true });
  }
  return (
    <div className="page stack">
      <h1>Account</h1>
      <p>{auth.email ?? ""}</p>
      <Button variant="secondary" onClick={() => void out()}>
        Sign out
      </Button>
      <p>
        <a href="/app">Back to your coaching</a>
      </p>
    </div>
  );
}
