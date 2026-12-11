import type { Session, SupabaseClient, User } from "@supabase/supabase-js";

/** Auth-flow parameters that must never stay in the address bar (codes, errors, tokens, flow state). */
const AUTH_PARAMS = [
  "code", "error", "error_code", "error_description", "state", "type", "flow",
  "access_token", "refresh_token", "expires_in", "expires_at", "token_type", "provider_token", "provider_refresh_token",
];

/** The PKCE code and any provider error from the current URL (query or hash). Never logged. */
export function readAuthParams(href: string = window.location.href): { code: string | null; error: string | null } {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : url.hash);
  return {
    code: url.searchParams.get("code"),
    error: url.searchParams.get("error") ?? url.searchParams.get("error_code") ?? hash.get("error") ?? hash.get("error_code"),
  };
}

/** Remove auth-flow parameters, keeping the route, other parameters and history state. No navigation. */
export function scrubAuthUrl(): void {
  const url = new URL(window.location.href);
  for (const p of AUTH_PARAMS) url.searchParams.delete(p);
  let hash = url.hash;
  if (hash.includes("=")) {
    const h = new URLSearchParams(hash.slice(1));
    for (const p of AUTH_PARAMS) h.delete(p);
    const rest = h.toString();
    hash = rest ? "#" + rest : "";
  }
  const search = url.searchParams.toString();
  window.history.replaceState(window.history.state, "", url.pathname + (search ? "?" + search : "") + hash);
}

export type Exchange = { session: Session | null; user: User | null; redirectType: string | null; failed: boolean };

// One exchange per code, even when React StrictMode runs an effect twice (a PKCE code is single-use).
const inflight = new Map<string, Promise<Exchange>>();

export function exchangeOnce(client: SupabaseClient, code: string): Promise<Exchange> {
  let p = inflight.get(code);
  if (!p) {
    p = client.auth.exchangeCodeForSession(code).then(
      (r) => {
        // The SDK returns redirectType ("recovery" for a password-reset link) but doesn't type it.
        const data = r.data as { session?: Session | null; user?: User | null; redirectType?: string | null } | null;
        return {
          session: data?.session ?? null,
          user: data?.user ?? data?.session?.user ?? null,
          redirectType: data?.redirectType ?? null,
          failed: Boolean(r.error) || !data?.session,
        };
      },
      () => ({ session: null, user: null, redirectType: null, failed: true }),
    );
    inflight.set(code, p);
  }
  return p;
}

/** Test seam only. */
export function resetExchangesForTests(): void {
  inflight.clear();
}
