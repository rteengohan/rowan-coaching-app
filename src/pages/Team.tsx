import team from "../generated/team.json";
import { Card } from "../ui/index.ts";
import "../styles/info.css";

interface Agent {
  id: string;
  name: string;
  firstName: string;
  role: string;
  personality: string;
  model: string;
  skills: string[];
  knowledge: { docs: string[]; examples: string[] };
  step12: { task: string; files: string; verified: string }[];
}
interface TeamData { generatedAt: string; agents: Agent[] }

const data = team as unknown as TeamData;

const MODEL: Record<string, string> = { opus: "Opus", sonnet: "Sonnet", haiku: "Haiku" };

function AgentCard({ a }: { a: Agent }) {
  const total = a.knowledge.docs.length + a.knowledge.examples.length;
  return (
    <li>
      <Card as="article" className="team-card" title={a.name} eyebrow={a.role}>
        <div className="stack-sm">
          <p>{a.personality}</p>
          <p><strong>Model: {MODEL[a.model] ?? "Not recorded"}</strong></p>
          <ul className="chips" aria-label={`Skills for ${a.name}`}>
            {a.skills.map((s) => <li className="chip" key={s}>{s}</li>)}
          </ul>
          <details>
            <summary>
              Knowledge: {a.knowledge.docs.length} docs, {a.knowledge.examples.length} examples
              <span className="visually-hidden"> ({total} files)</span>
            </summary>
            <ul className="files">
              {a.knowledge.docs.map((f) => <li key={`d-${f}`}>{f} (doc)</li>)}
              {a.knowledge.examples.map((f) => <li key={`e-${f}`}>{f} (example)</li>)}
            </ul>
          </details>
          <section aria-label={`Step 12 contributions by ${a.name}`}>
            <h3 className="eyebrow">Step 12 contributions</h3>
            {a.step12.length === 0 ? (
              <p className="muted">No Step 12 hand-off recorded yet</p>
            ) : (
              <ul className="files">
                {a.step12.map((c, i) => (
                  <li key={i}>
                    <strong>{c.task}</strong>
                    <br />Files: {c.files}
                    <br />Verified: {c.verified}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </Card>
    </li>
  );
}

export function Team() {
  return (
    <div className="page stack-lg">
      <header className="stack">
        <h1>Team</h1>
        <p className="lede">These are software agents that helped build this app. They never see client data.</p>
        <p className="muted small">Generated on {data.generatedAt}</p>
      </header>
      <ul className="team-grid" aria-label="Software agents">
        {data.agents.map((a) => <AgentCard key={a.id} a={a} />)}
      </ul>
    </div>
  );
}
