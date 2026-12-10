/*
 * Demo food log (Step 12, Wave 2). Owner: Basil. Route: /demo/food.
 *
 * Status: this page is Sandbox/Test (per-device demo, fictional data). The barcode lookup
 * is Live (keyless public Open Food Facts API) whenever the function reaches it.
 * Not medical advice: numbers come from package labels or estimates.
 *
 * Rules: unknown nutrients show as "Unknown", never 0 (D10, D28). Estimates are totalled
 * separately by default. ml is never converted to g (D28). Entries are saved to the demo
 * store (`foodEntries`) with a nutrient snapshot.
 */
import { useState, type FormEvent } from "react";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { useDemo } from "../../demo/useDemo.ts";
import { AskRowanFood } from "./AskRowanFood.tsx";
import { DEMO_CLIENT_ID } from "../../demo/seed.ts";
import { dateIn, formatInstant } from "../../copy/strings.ts";
import { newId } from "../../app/demo-helpers.tsx";
import type { FoodEntry, FoodNutrients, PortionUnit } from "../../domain/types.ts";
import { attributionFor, isValidBarcode, type LookupResult } from "../../food/off-client.ts";
import { hasAnyNutrient, type NormalizedProduct } from "../../food/normalize.ts";
import {
  computePortion,
  displayTotal,
  displayValue,
  partitionByEstimate,
  sumFood,
  type PortionResult,
} from "../../food/serving.ts";

const EXAMPLE_BARCODE = "3017620422003";
const UNITS: PortionUnit[] = ["g", "ml", "serving"];

type Lookup =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; result: LookupResult }
  | { kind: "offline" }
  | { kind: "error"; message: string };

interface Portion {
  amount: string;
  unit: PortionUnit;
}

/** Start from the unit this product can actually use, so the first result is useful. */
function defaultPortion(p: NormalizedProduct): Portion {
  if (hasAnyNutrient(p.per100g)) return { amount: "100", unit: "g" };
  if (hasAnyNutrient(p.per100ml)) return { amount: "100", unit: "ml" };
  if (hasAnyNutrient(p.perServing)) return { amount: "1", unit: "serving" };
  return { amount: "100", unit: "g" };
}

function parseOptional(raw: string): number | null | "invalid" {
  const t = raw.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : "invalid";
}

function nutrientLine(n: FoodNutrients): string {
  return `${displayValue(n.energyKcal, "kcal")} · protein ${displayValue(n.protein, "g", 1)} · carbs ${displayValue(n.carbs, "g", 1)} · fat ${displayValue(n.fat, "g", 1)}`;
}

export function Food() {
  const { state, store } = useDemo();
  const [barcode, setBarcode] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ kind: "idle" });
  const [reachable, setReachable] = useState(false);
  const [portion, setPortion] = useState<Portion>({ amount: "100", unit: "g" });
  const [logError, setLogError] = useState<string | null>(null);
  const [combine, setCombine] = useState(false);
  const [manual, setManual] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "", estimate: true });
  const [manualError, setManualError] = useState<string | null>(null);

  const tz = state?.prefs.tz ?? "America/New_York";

  async function runLookup(raw: string) {
    const code = raw.trim();
    setLogError(null);
    if (!isValidBarcode(code)) {
      setLookup({ kind: "done", result: { status: "invalid", source: "open-food-facts", attribution: attributionFor() } });
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setLookup({ kind: "offline" });
      return;
    }
    setLookup({ kind: "loading" });
    let body: LookupResult;
    try {
      const res = await fetch(`/api/food?barcode=${encodeURIComponent(code)}`);
      body = (await res.json()) as LookupResult;
    } catch {
      // A network failure is treated as offline. Manual entry still works.
      setLookup({ kind: "offline" });
      return;
    }
    if (body.status === "found" || body.status === "not_found") setReachable(true);
    if (body.status === "found" && body.product) setPortion(defaultPortion(body.product));
    setLookup(
      body.status === "error"
        ? { kind: "error", message: "The food database did not answer. Try again in a moment." }
        : { kind: "done", result: body },
    );
  }

  const found = lookup.kind === "done" && lookup.result.status === "found" ? lookup.result.product ?? null : null;
  const portionResult: PortionResult | null = found
    ? computePortion(found, { amount: Number(portion.amount), unit: portion.unit })
    : null;

  async function addFromLookup() {
    if (!found || !portionResult || portionResult.reason) return;
    const entry: FoodEntry = {
      id: newId(),
      clientId: DEMO_CLIENT_ID,
      loggedAt: new Date().toISOString(),
      source: "off",
      barcode: found.barcode,
      productName: found.name ?? `Unnamed product (${found.barcode})`,
      portion: { amount: Number(portion.amount), unit: portion.unit },
      nutrients: portionResult.nutrients,
      isEstimate: false,
    };
    try {
      await store.upsert("foodEntries", entry);
      setLookup({ kind: "idle" });
      setBarcode("");
    } catch {
      setLogError("Could not save to this device. Try again.");
    }
  }

  async function addManual(e: FormEvent) {
    e.preventDefault();
    setManualError(null);
    const name = manual.name.trim();
    const values = [manual.kcal, manual.protein, manual.carbs, manual.fat].map(parseOptional);
    if (name === "") return setManualError("Give the meal a name.");
    if (values.includes("invalid")) return setManualError("Use plain numbers (0 or more), or leave a box blank.");
    const [kcal, protein, carbs, fat] = values as (number | null)[];
    const entry: FoodEntry = {
      id: newId(),
      clientId: DEMO_CLIENT_ID,
      loggedAt: new Date().toISOString(),
      source: "manual",
      productName: name,
      portion: { amount: 1, unit: "serving" },
      nutrients: { energyKcal: kcal ?? null, protein: protein ?? null, carbs: carbs ?? null, fat: fat ?? null },
      isEstimate: manual.estimate,
    };
    try {
      await store.upsert("foodEntries", entry);
      setManual({ name: "", kcal: "", protein: "", carbs: "", fat: "", estimate: true });
    } catch {
      setManualError("Could not save to this device. Try again.");
    }
  }

  // Today's log, in the client's own zone (D20).
  const today = state ? dateIn(new Date(), tz) : "";
  const todays = (state?.foodEntries ?? [])
    .filter((e) => e.clientId === DEMO_CLIENT_ID && dateIn(new Date(e.loggedAt), tz) === today)
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  const { logged, estimates } = partitionByEstimate(todays);
  const loggedTotals = sumFood(logged);
  const estimateTotals = sumFood(estimates);
  const combinedTotals = sumFood(todays);

  const offline = lookup.kind === "offline";

  return (
    <div className="stack" data-testid="food-page">
      <header className="stack">
        <h1>Food log</h1>
        <p className="muted">Scan or type a package barcode, or add a meal by hand. Numbers come from labels or estimates. This is not medical advice.</p>
        <div className="row">
          <StatusBadge label="Sandbox/Test" />
          {reachable ? <StatusBadge label="Live" /> : null}
        </div>
        <p className="muted" data-testid="food-status-note">
          Sandbox/Test: this demo saves to this device only. Food lookup is Live: it uses the keyless Open Food Facts API when it can be reached.
        </p>
      </header>
      {state ? (
        <AskRowanFood state={state} store={store} today={today} todayOf={(iso) => dateIn(new Date(iso), tz)} />
      ) : null}

      <Card title="Look up a barcode">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void runLookup(barcode);
          }}
        >
          <Field label="Barcode" hint="8 to 14 digits, on the package.">
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]*"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              data-testid="barcode-input"
            />
          </Field>
          <div className="row">
            <Button type="submit" variant="primary" disabled={lookup.kind === "loading"} data-testid="barcode-lookup">
              Look up
            </Button>
            <Button
              type="button"
              variant="ghost"
              data-testid="barcode-example"
              onClick={() => {
                setBarcode(EXAMPLE_BARCODE);
                void runLookup(EXAMPLE_BARCODE);
              }}
            >
              Try example {EXAMPLE_BARCODE}
            </Button>
          </div>
        </form>

        <div aria-live="polite" data-testid="lookup-state">
          {lookup.kind === "loading" ? <p>Looking that up…</p> : null}
          {offline ? (
            <p role="status" data-testid="lookup-offline">
              You seem to be offline, so barcode lookup is paused. Manual entry below still works, and you can look up the barcode later.
            </p>
          ) : null}
          {lookup.kind === "error" ? (
            <div role="alert" className="stack" data-testid="lookup-error">
              <p>{lookup.message}</p>
              <Button type="button" variant="secondary" onClick={() => void runLookup(barcode)}>
                Try again
              </Button>
            </div>
          ) : null}
          {lookup.kind === "done" && lookup.result.status === "invalid" ? (
            <p role="alert" data-testid="lookup-invalid">That doesn't look like a barcode. Use 8 to 14 digits.</p>
          ) : null}
          {lookup.kind === "done" && lookup.result.status === "not_found" ? (
            <p role="status" data-testid="lookup-not-found">
              We couldn't find that barcode in Open Food Facts. You can still add the meal by hand below.
            </p>
          ) : null}
        </div>

        {found && portionResult ? (
          <section className="stack" aria-label="Product and portion" data-testid="product-card">
            <div>
              <h2 className="card__title">{found.name ?? "Unnamed product"}</h2>
              {found.brand ? <p className="muted">{found.brand}</p> : null}
              {found.quantity ? <p className="muted">Pack: {found.quantity}</p> : null}
              <p className="muted">
                Data:{" "}
                <a href={`https://world.openfoodfacts.org/product/${found.barcode}`} target="_blank" rel="noopener noreferrer">
                  Open Food Facts
                </a>{" "}
                (ODbL database, DbCL contents)
              </p>
            </div>

            <div className="row">
              <Field label="Amount">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={portion.amount}
                  onChange={(e) => setPortion({ ...portion, amount: e.target.value })}
                  data-testid="portion-amount"
                />
              </Field>
              <Field label="Unit">
                <select value={portion.unit} onChange={(e) => setPortion({ ...portion, unit: e.target.value as PortionUnit })} data-testid="portion-unit">
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div data-testid="portion-result">
              <p>{nutrientLine(portionResult.nutrients)}</p>
              {portionResult.reason ? (
                <p role="status" className="muted" data-testid="portion-reason">
                  {portionResult.reason} Try grams or ml instead, or log it by hand.
                </p>
              ) : null}
            </div>

            <Button type="button" variant="primary" block disabled={portionResult.reason !== undefined} onClick={() => void addFromLookup()} data-testid="add-from-lookup">
              Add to today's log
            </Button>
            {logError ? <p role="alert">{logError}</p> : null}
          </section>
        ) : null}
      </Card>

      <Card title="Add a meal by hand">
        <form className="stack" onSubmit={(e) => void addManual(e)} data-testid="manual-form">
          <Field label="Meal name">
            <input type="text" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} data-testid="manual-name" />
          </Field>
          <div className="row">
            <Field label="kcal (optional)">
              <input type="text" inputMode="decimal" value={manual.kcal} onChange={(e) => setManual({ ...manual, kcal: e.target.value })} />
            </Field>
            <Field label="Protein g (optional)">
              <input type="text" inputMode="decimal" value={manual.protein} onChange={(e) => setManual({ ...manual, protein: e.target.value })} />
            </Field>
            <Field label="Carbs g (optional)">
              <input type="text" inputMode="decimal" value={manual.carbs} onChange={(e) => setManual({ ...manual, carbs: e.target.value })} />
            </Field>
            <Field label="Fat g (optional)">
              <input type="text" inputMode="decimal" value={manual.fat} onChange={(e) => setManual({ ...manual, fat: e.target.value })} />
            </Field>
          </div>
          <label className="row">
            <input type="checkbox" checked={manual.estimate} onChange={(e) => setManual({ ...manual, estimate: e.target.checked })} data-testid="manual-estimate" />
            <span>Estimate (a rough guess, counted in its own total)</span>
          </label>
          {manualError ? <p role="alert">{manualError}</p> : null}
          <Button type="submit" variant="secondary" block>
            Add meal
          </Button>
        </form>
      </Card>

      <Card title="Today's log">
        {todays.length === 0 ? (
          <p className="muted" data-testid="log-empty">Nothing logged yet today. Every entry you add helps you see your pattern. There's no wrong start.</p>
        ) : (
          <ul className="stack" data-testid="log-list">
            {todays.map((e) => (
              <li key={e.id} className="stack" data-testid="log-item">
                <div>
                  <strong>{e.productName}</strong>{" "}
                  <span className="muted">
                    {e.portion.amount} {e.portion.unit} · {formatInstant(e.loggedAt, tz)}
                  </span>
                </div>
                <p>{displayValue(e.nutrients.energyKcal, "kcal")}</p>
                {e.isEstimate ? <p className="muted">Estimate</p> : null}
                {e.source === "off" && e.barcode ? (
                  <p className="muted">
                    Data: <a href={`https://world.openfoodfacts.org/product/${e.barcode}`} target="_blank" rel="noopener noreferrer">Open Food Facts</a> (ODbL)
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {todays.length > 0 ? (
          <div className="stack" data-testid="totals">
            <label className="row">
              <input type="checkbox" checked={combine} onChange={(e) => setCombine(e.target.checked)} data-testid="combine-toggle" />
              <span>Combine estimates into the totals (clearly marked as including estimates)</span>
            </label>
            {combine ? (
              <p data-testid="total-combined">
                <strong>Combined, includes estimates:</strong> {displayTotal(combinedTotals.energyKcal, "kcal")}
              </p>
            ) : (
              <>
                <p data-testid="total-logged">
                  <strong>From labels:</strong> {displayTotal(loggedTotals.energyKcal, "kcal")} · {loggedTotals.items} item{loggedTotals.items === 1 ? "" : "s"}
                </p>
                <p data-testid="total-estimates">
                  <strong>Estimates (separate):</strong> {displayTotal(estimateTotals.energyKcal, "kcal")} · {estimateTotals.items} item{estimateTotals.items === 1 ? "" : "s"}
                </p>
              </>
            )}
            <p className="muted">Unknown values are not counted as zero. "+ unknown" shows how many items are missing a number.</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
