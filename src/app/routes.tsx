import type { ReactNode } from "react";
import { Navigate, Outlet, type RouteObject } from "react-router-dom";

/*
 * Route table (Wave 0 scaffold, owner: Ines).
 *
 * To wire a real page later, change ONLY its binding below, for example:
 *   const Home = stub("Rowan Coaching");          // before
 *   import Home from "../pages/Home.tsx";         // after (move it up to the imports)
 * The `routes` array at the bottom never needs to change for that.
 *
 * Protected routes (/app/*, /agents) are wrapped in `RequireAuth`. Until Odile's real
 * guard lands (Wave 2, src/app/RequireAuth.tsx) the placeholder ALWAYS denies: fail closed.
 * The demo Client/Coach switch is a UI value only and never satisfies this guard.
 */

function stub(title: string, note?: string) {
  function StubPage() {
    return (
      <main>
        <h1>{title}</h1>
        {note ? <p>{note}</p> : null}
      </main>
    );
  }
  StubPage.displayName = `Stub(${title})`;
  return StubPage;
}

/* ---- Page bindings: swap each line for an import when the real page exists ---- */
const Shell = function StubShell() {
  return <Outlet />;
};
const Home = stub("Rowan Coaching", "Public demo with fictional data only.");
const DemoToday = stub("Demo: Today");
const DemoInbox = stub("Demo: Coach inbox");
const DemoAgenda = stub("Demo: Call agenda");
const HowItWorks = stub("How it works");
const Resources = stub("Resources");
const Team = stub("Team");
const Install = stub("Install the app");
const SignIn = stub("Sign in", "Needs account");
const SignUp = stub("Create account", "Needs account");
const Recover = stub("Recover password", "Needs account");
const AuthCallback = stub("Signing you in", "Needs account");
const AppHome = stub("Your coaching");
const AgentsConsole = stub("Agents console");
const NotFound = stub("Page not found", "Check the address, or go back to the start.");

/** Placeholder guard. Always denies until the real auth guard replaces this binding. */
function RequireAuth({ children }: { children?: ReactNode }) {
  void children; // never rendered: fail closed
  return (
    <main role="alert" data-testid="auth-denied">
      <h1>Sign-in required (Needs account)</h1>
      <p>This area needs a signed-in account. The public demo works without one.</p>
    </main>
  );
}
/* ---- End of page bindings ---- */

export const routes: RouteObject[] = [
  {
    path: "/",
    element: <Shell />,
    children: [
      { index: true, element: <Home /> },

      // Public demo (D5): fully client-side, fictional data, no real role.
      { path: "demo", element: <Navigate to="/demo/today" replace /> },
      { path: "demo/today", element: <DemoToday /> },
      { path: "demo/inbox", element: <DemoInbox /> },
      { path: "demo/agenda", element: <DemoAgenda /> },

      // Public information pages
      { path: "how-it-works", element: <HowItWorks /> },
      { path: "resources", element: <Resources /> },
      { path: "team", element: <Team /> },
      { path: "install", element: <Install /> },

      // Auth pages (Odile, Wave 2)
      { path: "auth/sign-in", element: <SignIn /> },
      { path: "auth/sign-up", element: <SignUp /> },
      { path: "auth/recover", element: <Recover /> },
      { path: "auth/callback", element: <AuthCallback /> },

      // Protected: fail closed
      { path: "app/*", element: <RequireAuth><AppHome /></RequireAuth> },
      { path: "agents", element: <RequireAuth><AgentsConsole /></RequireAuth> },

      { path: "*", element: <NotFound /> },
    ],
  },
];
