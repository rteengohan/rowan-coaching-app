/*
 * Demo payments (Step 12, Wave 2). Owner: Hollis. Route: /demo/payments.
 *
 * Status: Sandbox/Test. Records are fictional and per-device. A card is only "paid" after a
 * signature-verified webhook, never from a redirect, so this page never marks a card paid.
 * Zelle is only "paid" once the coach verifies it. Payee details come from Rowan: Needs owner approval.
 */
import { useState, type FormEvent } from "react";
import { Button, Card, Field, StatusBadge } from "../../ui/index.ts";
import { useDemo } from "../../demo/useDemo.ts";
import { DEMO_CLIENT_ID } from "../../demo/seed.ts";
import { dateIn, formatInstant } from "../../copy/strings.ts";
import { ActionError, newId, useAsyncAction } from "../../app/demo-helpers.tsx";
import type { PaymentRecord } from "../../domain/types.ts";
import { PLANS, formatUsd } from "../../payments/plans.ts";
import { rejectZelle, reportZelle, verifyZelle } from "../../payments/ledger.ts";

const STATUS_TEXT: Record<PaymentRecord["status"], string> = {
  pending: "Due",
  reported: "Reported, waiting for the coach to verify",
  verified: "Paid (Zelle verified by the coach)",
  paid: "Paid (card, confirmed by webhook)",
  failed: "Unsuccessful",
};

type CardState = { kind: "idle" } | { kind: "busy" } | { kind: "not_configured" } | { kind: "signin" } | { kind: "error" };

export function Payments() {
  const { state, store } = useDemo();
  const action = useAsyncAction();
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [card, setCard] = useState<CardState>({ kind: "idle" });

  if (!state) return <p role="status">Loading payments…</p>;

  const tz = state.prefs.tz;
  const month = dateIn(new Date(), tz).slice(0, 7);
  const plan = PLANS.individual;
  const mine = state.payments
    .filter((p) => p.clientId === DEMO_CLIENT_ID)
    .sort((a, b) => b.periodMonth.localeCompare(a.periodMonth) || b.createdAt.localeCompare(a.createdAt));
  const current = mine.find((p) => p.periodMonth === month && p.method === "zelle");
  const currentAny = mine.find((p) => p.periodMonth === month && (p.status === "paid" || p.status === "verified"));
  const reported = state.payments.filter((p) => p.method === "zelle" && p.status === "reported");

  function nowIso(): string {
    return new Date().toISOString();
  }

  async function submitZelle(e: FormEvent) {
    e.preventDefault();
    await action.run(async () => {
      const now = nowIso();
      const base: PaymentRecord =
        current && current.status === "pending"
          ? current
          : {
              id: newId(),
              clientId: DEMO_CLIENT_ID,
              planId: plan.id,
              periodMonth: month,
              amountCents: plan.monthlyCents,
              currency: "USD",
              method: "zelle",
              status: "pending",
              createdAt: now,
              updatedAt: now,
            };
      const input: { reference?: string; paidOn?: string; now: string } = { now };
      if (reference.trim()) input.reference = reference;
      if (paidOn) input.paidOn = paidOn;
      await store.upsert("payments", reportZelle(base, input));
      setReference("");
      setPaidOn("");
    }, "Could not save your Zelle report. Try again.");
  }

  async function payByCard() {
    setCard({ kind: "busy" });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: plan.id, periodMonth: month }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; reason?: string };
      if (res.status === 503 || body.reason === "not_configured") setCard({ kind: "not_configured" });
      else if (res.status === 401) setCard({ kind: "signin" });
      else if (res.ok && typeof body.url === "string") window.location.assign(body.url);
      else setCard({ kind: "error" });
    } catch {
      setCard({ kind: "error" });
    }
  }

  return (
    <div className="stack">
      <h1>Payments</h1>
      <p>
        <StatusBadge label="Sandbox/Test" /> Fictional demo records. No real money moves here.
      </p>

      <Card title="Your plan" className="stack">
        <p>
          {plan.name}: {formatUsd(plan.monthlyCents)} per month, paid in advance.
        </p>
        <p>
          This month ({month}):{" "}
          <strong>{currentAny ? STATUS_TEXT[currentAny.status] : current ? STATUS_TEXT[current.status] : "Due"}</strong>
        </p>
      </Card>

      <Card title="Pay by card" className="stack">
        <Button type="button" variant="primary" disabled={card.kind === "busy"} onClick={() => void payByCard()}>
          Pay by card
        </Button>
        {card.kind === "not_configured" ? (
          <p role="status">
            <StatusBadge label="Sandbox/Test" /> Card checkout: Sandbox/Test, needs a test-mode Stripe account.
          </p>
        ) : null}
        {card.kind === "signin" ? (
          <p role="status">
            <StatusBadge label="Needs account" /> Sign in to pay by card. Card checkout also needs a test-mode Stripe account.
          </p>
        ) : null}
        {card.kind === "error" ? <p role="alert">Card checkout is unavailable right now. Try again later.</p> : null}
        <p>A card payment shows as paid only after Stripe confirms it to our server, not when you return to this page.</p>
      </Card>

      <Card title="Pay by Zelle" className="stack">
        <p>
          <StatusBadge label="Needs owner approval" /> Zelle payee details come from Rowan and are not shown yet.
        </p>
        <form onSubmit={(e) => void submitZelle(e)} className="stack">
          <Field label="Reference (optional)" hint="For example the memo you used.">
            <input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <Field label="Date you paid (optional)">
            <input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Button type="submit" variant="secondary" disabled={action.busy || current?.status === "reported" || !!currentAny}>
            I paid by Zelle
          </Button>
        </form>
        <p>Your coach checks the payment. It counts as paid only after they verify it.</p>
        <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
      </Card>

      <Card title="History" className="stack">
        {mine.length === 0 ? (
          <p>No payments yet.</p>
        ) : (
          <ul>
            {mine.map((p) => (
              <li key={p.id}>
                {p.periodMonth}: {formatUsd(p.amountCents)} by {p.method === "card" ? "card" : "Zelle"}. {STATUS_TEXT[p.status]}.
                {p.reference ? ` ${p.reference}.` : ""} Updated {formatInstant(p.updatedAt, tz)}.
              </li>
            ))}
          </ul>
        )}
      </Card>

      {state.role === "coach" ? (
        <Card title="Verify Zelle reports" className="stack">
          {reported.length === 0 ? (
            <p>No Zelle reports waiting.</p>
          ) : (
            <ul>
              {reported.map((p) => (
                <li key={p.id} className="stack">
                  <span>
                    Juniper Vale (demo), {p.periodMonth}: {formatUsd(p.amountCents)}. {p.reference ?? ""}
                  </span>
                  <span>
                    <Button
                      type="button"
                      variant="primary"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(async () => {
                          await store.upsert("payments", verifyZelle(p, { now: nowIso() }));
                        }, "Could not verify. Try again.")
                      }
                    >
                      Verify
                    </Button>{" "}
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={action.busy}
                      onClick={() =>
                        void action.run(async () => {
                          await store.upsert("payments", rejectZelle(p, { note: "coach did not see it", now: nowIso() }));
                        }, "Could not update. Try again.")
                      }
                    >
                      Not received
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
