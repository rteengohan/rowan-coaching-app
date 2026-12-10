/*
 * Small helpers shared by the demo pages and the shell. Authored by Wren in
 * src/pages/demo/Today.tsx (Wave 1); moved here unchanged by Ines during integration so
 * that the shell and other pages do not import from a page module.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card } from "../ui/index.ts";
import { copy } from "../copy/strings.ts";

/** A fresh UUID. Falls back when `crypto.randomUUID` is missing (older Safari, insecure origin). */
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface AsyncAction {
  busy: boolean;
  error: string | null;
  /** Runs `fn`. Resolves true on success, false on failure (and sets `error` to `failMessage`). */
  run(fn: () => Promise<void>, failMessage?: string): Promise<boolean>;
  /** Re-runs the last `fn` passed to `run`. */
  retry(): Promise<boolean>;
  clearError(): void;
}

/** Busy, error and retry state for one async action. Safe if the component unmounts mid-flight. */
export function useAsyncAction(): AsyncAction {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const last = useRef<{ fn: () => Promise<void>; failMessage: string } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<void>, failMessage: string = copy.errors.generic) => {
    last.current = { fn, failMessage };
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch {
      if (mounted.current) setError(failMessage);
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const retry = useCallback(async () => {
    const previous = last.current;
    if (!previous) return false;
    return run(previous.fn, previous.failMessage);
  }, [run]);

  const clearError = useCallback(() => setError(null), []);

  return { busy, error, run, retry, clearError };
}

export function ActionError(p: { message: string | null; onRetry(): void; busy: boolean }) {
  if (!p.message) return null;
  return (
    <div role="alert" className="inline-error stack">
      <p>{p.message}</p>
      <Button type="button" variant="secondary" onClick={p.onRetry} disabled={p.busy}>
        {copy.errors.retry}
      </Button>
    </div>
  );
}

/** A gentle "you're in the other demo view" note with one button. Demo view, not security. */
export function ViewSwitchNote(p: { title: string; body: string; buttonLabel: string; onSwitch(): Promise<void> }) {
  const action = useAsyncAction();
  return (
    <Card title={p.title} className="stack">
      <p>{p.body}</p>
      <Button
        type="button"
        variant="primary"
        disabled={action.busy}
        onClick={() => void action.run(p.onSwitch, copy.demoBar.switchFailed)}
      >
        {p.buttonLabel}
      </Button>
      <ActionError message={action.error} onRetry={() => void action.retry()} busy={action.busy} />
    </Card>
  );
}
