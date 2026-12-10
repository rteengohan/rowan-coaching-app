import { Navigate, type RouteObject } from "react-router-dom";
import { Shell } from "./Shell.tsx";
import { PersonalTraining, PracticeCalendar, SampleCalendar } from "../pilot/Pilot.tsx";
import { Home } from "../pages/Home.tsx";
import { Today as DemoToday } from "../pages/demo/Today.tsx";
import { CoachInbox as DemoInbox } from "../pages/demo/CoachInbox.tsx";
import { Agenda as DemoAgenda } from "../pages/demo/Agenda.tsx";
import { Install } from "../pages/Install.tsx";
import { CheckIn as DemoCheckIn } from "../pages/demo/CheckIn.tsx";
import { Progress as DemoProgress } from "../pages/demo/Progress.tsx";
import { Messages as DemoMessages } from "../pages/demo/Messages.tsx";
import { Food as DemoFood } from "../pages/demo/Food.tsx";
import { Payments as DemoPayments } from "../pages/demo/Payments.tsx";
import { Schedule as DemoSchedule } from "../pages/demo/Schedule.tsx";
import { Notifications as DemoNotifications } from "../pages/demo/Notifications.tsx";
import { HowItWorks } from "../pages/HowItWorks.tsx";
import { Resources } from "../pages/Resources.tsx";
import { Team } from "../pages/Team.tsx";
import { SignIn } from "../pages/auth/SignIn.tsx";
import { SignUp } from "../pages/auth/SignUp.tsx";
import { Recover } from "../pages/auth/Recover.tsx";
import { ResetPassword } from "../pages/auth/ResetPassword.tsx";
import { AuthCallback } from "../pages/auth/AuthCallback.tsx";
import { AppHome } from "../pages/app/AppHome.tsx";
import { Account } from "../pages/app/Account.tsx";
import { AgentsConsole } from "../pages/AgentsConsole.tsx";
import { RequireAuth } from "./RequireAuth.tsx";
import { Routines as DemoRoutines } from "../pages/demo/Routines.tsx";
import { Challenge as DemoChallenge } from "../pages/demo/Challenge.tsx";
import { Sessions as DemoSessions } from "../pages/demo/Sessions.tsx";

/*
 * Route table (Wave 0 scaffold, owner: Ines).
 *
 * To wire a real page later, change ONLY its binding below, for example:
 *   const Team = stub("Team");                    // before
 *   import { Team } from "../pages/Team.tsx";     // after (named export, in the imports)
 * The `routes` array at the bottom never needs to change for that.
 *
 * Protected routes (/app/*, /agents) are wrapped in Odile's `RequireAuth`, which fails closed
 * in every state except a verified signed-in user with the required flag.
 * The demo Client/Coach switch is a UI value only and never satisfies this guard.
 */

function stub(title: string, note?: string) {
  function StubPage() {
    // The Shell provides <main>; stubs render a page section only.
    return (
      <div className="page stack">
        <h1>{title}</h1>
        {note ? <p>{note}</p> : null}
      </div>
    );
  }
  StubPage.displayName = `Stub(${title})`;
  return StubPage;
}

const NotFound = stub("Page not found", "Check the address, or go back to the start.");

export const routes: RouteObject[] = [
  { path: "/app", element: <RequireAuth><PersonalTraining /></RequireAuth> },
  { path: "/demo/calendar", element: <SampleCalendar /> },
  { path: "/demo/practice", element: <PracticeCalendar /> },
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
      { path: "demo/check-in", element: <DemoCheckIn /> },
      { path: "demo/progress", element: <DemoProgress /> },
      { path: "demo/messages", element: <DemoMessages /> },
      { path: "demo/food", element: <DemoFood /> },
      { path: "demo/payments", element: <DemoPayments /> },
      { path: "demo/schedule", element: <DemoSchedule /> },
      { path: "demo/notifications", element: <DemoNotifications /> },
      { path: "demo/routines", element: <DemoRoutines /> },
      { path: "demo/challenge", element: <DemoChallenge /> },
      { path: "demo/sessions", element: <DemoSessions /> },

      // Public information pages
      { path: "how-it-works", element: <HowItWorks /> },
      { path: "resources", element: <Resources /> },
      { path: "team", element: <Team /> },
      { path: "install", element: <Install /> },

      // Auth pages (Odile, Wave 2)
      { path: "auth/sign-in", element: <SignIn /> },
      { path: "auth/sign-up", element: <SignUp /> },
      { path: "auth/recover", element: <Recover /> },
      { path: "auth/reset", element: <ResetPassword /> },
      { path: "auth/callback", element: <AuthCallback /> },

      // Protected: fail closed
      { path: "app/access", element: <RequireAuth requireSuperAdmin><AppHome /></RequireAuth> },
      { path: "app/account", element: <RequireAuth><Account /></RequireAuth> },
      { path: "app/*", element: <RequireAuth><NotFound /></RequireAuth> },
      { path: "agents", element: <RequireAuth requireSuperAdmin><AgentsConsole /></RequireAuth> },

      { path: "*", element: <NotFound /> },
    ],
  },
];
