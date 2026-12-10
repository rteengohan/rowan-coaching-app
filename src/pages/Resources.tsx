import { Link } from "react-router-dom";
import { Card } from "../ui/index.ts";
import "../styles/info.css";

interface Ext { name: string; href: string; about: string }

const classLinks: readonly Ext[] = [
  { name: "Netlify MCP / API", href: "https://mcp-api.netlify.app/", about: "Class reference for Netlify's MCP and API." },
  { name: "Step guide artifact", href: "https://claude.ai/artifact/LfL5jrYCVci8WDbLwCWhWX", about: "The step-by-step class guide." },
];

const docs: readonly Ext[] = [
  { name: "Netlify Functions", href: "https://docs.netlify.com/build/functions/overview/", about: "How server functions are written and run." },
  { name: "Netlify file-based configuration", href: "https://docs.netlify.com/build/configure-builds/file-based-configuration/", about: "The netlify.toml settings." },
  { name: "Supabase Auth", href: "https://supabase.com/docs/guides/auth", about: "Sign-in and sessions." },
  { name: "Supabase Row Level Security", href: "https://supabase.com/docs/guides/database/postgres/row-level-security", about: "Per-row access rules." },
  { name: "Open Food Facts API", href: "https://openfoodfacts.github.io/openfoodfacts-server/api/", about: "Food product lookup by barcode." },
  { name: "Stripe Checkout (test mode)", href: "https://docs.stripe.com/payments/checkout", about: "Card checkout, tried with test cards only." },
  { name: "web.dev Progressive Web Apps", href: "https://web.dev/learn/pwa", about: "Installable, offline-ready web apps." },
  { name: "MDN Service Worker API", href: "https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API", about: "Offline caching and background behaviour." },
  { name: "Apple Human Interface Guidelines", href: "https://developer.apple.com/design/human-interface-guidelines/", about: "Design guidance for Apple platforms." },
  { name: "WCAG 2.2", href: "https://www.w3.org/TR/WCAG22/", about: "The accessibility standard we aim for (AA)." },
  { name: "Claude Code subagents", href: "https://docs.claude.com/en/docs/claude-code/sub-agents", about: "How the project's software agents are defined." },
  { name: "Anthropic Messages API", href: "https://docs.claude.com/en/api/messages", about: "The API behind the Agents console." },
];

function ExtLink({ l }: { l: Ext }) {
  return (
    <li>
      <a href={l.href} target="_blank" rel="noopener noreferrer">
        {l.name} <span className="small">(opens in a new tab)</span>
      </a>
      <p>{l.about}</p>
    </li>
  );
}

export function Resources() {
  return (
    <div className="page stack-lg">
      <header className="stack">
        <h1>Resources</h1>
        <p className="lede">Where the project lives, the class material, and the official docs we build on.</p>
      </header>

      <Card as="section" title="Project">
        <ul className="link-list">
          <ExtLink l={{ name: "Public repository", href: "https://github.com/rteengohan/rowan-coaching-app", about: "All the code and docs. Fictional data only." }} />
          <li><a href="/guide/">Walkthrough guide</a><p>The 90-second demo, routes and how to reset.</p></li>
          <li><Link to="/how-it-works">How it works</Link><p>The weekly handoff and what is live.</p></li>
          <li><Link to="/team">Team</Link><p>The software agents that helped build this app.</p></li>
          <li><Link to="/install">Install help</Link><p>Add the app to your Home Screen.</p></li>
        </ul>
      </Card>

      <Card as="section" title="Class">
        <ul className="link-list">{classLinks.map((l) => <ExtLink key={l.href} l={l} />)}</ul>
      </Card>

      <Card as="section" title="Official docs">
        <ul className="link-list">{docs.map((l) => <ExtLink key={l.href} l={l} />)}</ul>
      </Card>

      <Card as="section" title="Data attribution">
        <p>
          Food data comes from Open Food Facts, available under the Open Database License (ODbL), with contents under
          the Database Contents License (DbCL).{" "}
          <a href="https://world.openfoodfacts.org/terms-of-use" target="_blank" rel="noopener noreferrer">
            Open Food Facts terms <span className="small">(opens in a new tab)</span>
          </a>
        </p>
      </Card>
    </div>
  );
}
