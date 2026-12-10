import { Link } from "react-router-dom";
import { Card, StatusBadge } from "../ui/index.ts";
import type { StatusLabel } from "../domain/types.ts";
import "../styles/info.css";

const copy = {
  title: "How it works",
  lede: "One weekly handoff, from a quick question to the next call. Everything in the public demo uses fictional data and stays in this browser on this device. Nobody else receives it.",
  steps: [
    ["Capture", "A client taps Ask Rowan, adds a note, photo, clip or voice message, and chooses whether to share it. Three taps with the sample clip."],
    ["Coach review", "The coach opens the inbox, sees only what was shared, replies, and can tap Flag for weekly call."],
    ["Next-call agenda", "An item reaches the next call agenda only when the coach taps Flag for weekly call. A reply alone doesn't add it. No copying."],
    ["Follow-up", "The coach adds a follow-up. The client sees it on Today."],
  ] as const,
};

const live: ReadonlyArray<{ what: string; label: StatusLabel; note: string }> = [
  { what: "Sample week (the public demo)", label: "Live", note: "Runs on this device with fictional data." },
  { what: "Sign-in and real accounts", label: "Needs account", note: "Waiting on a Supabase project. Protected pages stay closed." },
  { what: "Food lookup", label: "Sandbox/Test", note: "Open Food Facts, test use only." },
  { what: "Card checkout", label: "Sandbox/Test", note: "Stripe test mode. No real money." },
  { what: "Video calls", label: "Needs account", note: "Needs a video provider account." },
  { what: "Reminders by email or push", label: "Needs account", note: "In-app preview only. No real messages." },
  { what: "Installing to your Home Screen", label: "Needs device test", note: "Works in emulation. Not yet checked on real phones." },
  { what: "Agents console", label: "Needs owner approval", note: "Rowan must approve before any live change." },
];

export function HowItWorks() {
  return (
    <div className="page stack-lg">
      <header className="stack">
        <h1>{copy.title}</h1>
        <p className="lede">{copy.lede}</p>
        <p className="cluster">
          <Link className="btn btn--primary" to="/demo/today">Try the sample week</Link>
          <a className="btn btn--secondary" href="/guide/">Read the guide</a>
        </p>
      </header>

      <Card as="section" title="The weekly handoff">
        <ol className="info-steps">
          {copy.steps.map(([name, text]) => (
            <li key={name}>
              <strong>{name}.</strong> {text}
            </li>
          ))}
        </ol>
      </Card>

      <Card as="section" title="Demo and real accounts">
        <p>
          The public demo works signed out, with no camera, no card and no AI credits. Its Client / Coach switch is a
          demo view only. It never grants a real role.
        </p>
        <p>
          Real accounts need sign-in. Until accounts are set up, protected pages stay closed rather than open.
        </p>
      </Card>

      <Card as="section" title="Privacy">
        <ul>
          <li>A draft is private. Even your coach cannot see it.</li>
          <li>Only an item you deliberately share reaches your assigned coach, and only that coach.</li>
          <li>No AI ever sees client data. The software agents that helped build this app work from public technical material only.</li>
        </ul>
      </Card>

      <Card as="section" title="What's live">
        <table className="info-table">
          <caption className="visually-hidden">Status of each capability</caption>
          <thead>
            <tr>
              <th scope="col">Capability</th>
              <th scope="col">Status</th>
              <th scope="col">Note</th>
            </tr>
          </thead>
          <tbody>
            {live.map((r) => (
              <tr key={r.what}>
                <th scope="row">{r.what}</th>
                <td><StatusBadge label={r.label} /></td>
                <td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <p className="cluster">
        <a href="/guide/">Walkthrough guide</a>
        <Link to="/demo/today">Open the demo</Link>
      </p>
    </div>
  );
}
