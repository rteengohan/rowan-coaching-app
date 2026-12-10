/*
 * React hook for the per-browser demo store (owner: Ines).
 * Loads once, then re-renders after every store change (share, reply, reset, view switch).
 * The demo role in `state.role` is a VIEW ONLY value, never authorization.
 */
import { useEffect, useState } from "react";
import { demoStore } from "./store.ts";
import type { DemoState, DemoStore } from "./store-contract.ts";

/** `store` is injectable for tests; the app always uses the default singleton. */
export function useDemo(store: DemoStore = demoStore): { state: DemoState | null; store: DemoStore } {
  const [state, setState] = useState<DemoState | null>(null);

  useEffect(() => {
    let active = true;
    // Subscribe before loading, so a change that lands during the load is not missed.
    const unsubscribe = store.subscribe((s) => {
      if (active) setState(s);
    });
    store.load().then(
      (s) => {
        if (active) setState((prev) => prev ?? s);
      },
      () => {
        // Storage unavailable: leave state null; the page shows its error/empty state.
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [store]);

  return { state, store };
}
