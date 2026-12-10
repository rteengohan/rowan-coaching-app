import type { VerifiedUser, VerifyUser } from "./contracts.ts";

/*
 * Verifies the caller with their OWN token (D23). No privileged Supabase key, no auth.admin.*.
 * Steps: GET /auth/v1/user (validates the token with Supabase Auth), then read the caller's own
 * profiles row under RLS with the same token. Fails closed (null) on anything unexpected.
 * Never logs tokens.
 */
const TIMEOUT_MS = 5000;

type Deps = { fetch: typeof fetch; supabaseUrl: string; publishableKey: string };

export function makeVerifyUser(deps: Deps): VerifyUser {
  const base = deps.supabaseUrl.replace(/\/+$/, "");
  return async (req: Request): Promise<VerifiedUser | null> => {
    if (!base || !deps.publishableKey) return null;
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "");
    const token = match?.[1];
    if (!token) return null;
    const headers = { apikey: deps.publishableKey, authorization: `Bearer ${token}` };

    const get = async (path: string): Promise<unknown> => {
      const res = await deps.fetch(`${base}${path}`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status !== 200) throw new Error("non-200");
      return await res.json();
    };

    try {
      const user = (await get("/auth/v1/user")) as { id?: unknown; email?: unknown } | null;
      const userId = user?.id;
      if (typeof userId !== "string" || !/^[0-9a-f-]{36}$/i.test(userId)) return null;
      const rows = (await get(
        `/rest/v1/profiles?select=is_super_admin&id=eq.${encodeURIComponent(userId)}`,
      )) as unknown;
      if (!Array.isArray(rows) || rows.length !== 1) return null;
      const flag = (rows[0] as { is_super_admin?: unknown } | null)?.is_super_admin;
      return {
        userId,
        email: typeof user?.email === "string" ? user.email : undefined,
        isSuperAdmin: flag === true,
      };
    } catch {
      return null;
    }
  };
}

export const verifyUser: VerifyUser = (req) =>
  makeVerifyUser({
    fetch: globalThis.fetch,
    supabaseUrl: process.env["SUPABASE_URL"] ?? "",
    publishableKey: process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "",
  })(req);
