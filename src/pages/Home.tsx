/*
 * Home. Wave 1, owner: Wren.
 * One value statement, one obvious primary action ("Try a sample week"), three benefits,
 * and a small honest-status strip. No clutter.
 */
import { Link, useNavigate } from "react-router-dom";
import { Button, Card, StatusBadge } from "../ui/index.ts";
import { useDemo } from "../demo/useDemo.ts";
import { copy } from "../copy/strings.ts";
import { ActionError, useAsyncAction } from "../app/demo-helpers.tsx";

export function Home() {
  const { store } = useDemo();
  const navigate = useNavigate();
  const start = useAsyncAction();

  return (
    <div className="page stack">
      <section className="hero stack" aria-labelledby="home-title">
        <h1 id="home-title">{copy.home.title}</h1>
        <p className="lede">{copy.home.lede}</p>
        <div className="stack">
          <Button
            type="button"
            variant="primary"
            data-testid="try-sample-week"
            disabled={start.busy}
            onClick={() =>
              void start.run(async () => {
                await store.setRole("client");
                navigate("/demo/today");
              }, copy.demoBar.switchFailed)
            }
          >
            {copy.home.primary}
          </Button>
          <p className="muted">{copy.home.primaryHint}</p>
          <ActionError message={start.error} onRetry={() => void start.retry()} busy={start.busy} />
          <p>
            <Link to="/how-it-works">{copy.home.secondary}</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="home-benefits" className="stack">
        <h2 id="home-benefits">{copy.home.benefitsTitle}</h2>
        <ul className="stack benefits">
          {copy.home.benefits.map((b) => (
            <li key={b.title}>
              <strong>{b.title}</strong>
              <p>{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <Card title={copy.home.honestyTitle} className="honesty stack">
        <ul className="stack">
          {copy.home.honesty.map((row) => (
            <li key={row.name} className="cluster">
              <span>{row.name}</span>
              <StatusBadge label={row.label} />
              <span className="muted">{row.detail}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
