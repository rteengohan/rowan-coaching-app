/*
 * Shared contracts for Netlify Functions v2 (Web Request -> Response). Owner: Ines.
 *
 * D23: functions see only SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY plus the caller's own
 * access token. They forward that token so RLS applies. There is no service-role, secret
 * or admin key, and nothing here may call auth.admin.*.
 *
 * Limits (retrieved 2026-12-10, https://docs.netlify.com/build/functions/configuration/):
 * sync 60 s, scheduled 30 s, background 15 min, buffered payload 6 MB. Media never passes
 * through a function (D8).
 */

/** The caller, as established by validating their token with Supabase Auth and reading
 * their own `profiles` row under RLS. `isSuperAdmin` grants no client data (D25). */
export type VerifiedUser = {
  userId: string;
  email?: string;
  isSuperAdmin: boolean;
};

/** Returns the verified caller, or null when the token is missing, invalid or expired.
 * Implemented by Odile in `_shared/auth.mts` (Wave 2). Must fail closed. */
export type VerifyUser = (req: Request) => Promise<VerifiedUser | null>;

/** Uniform error body. Never include tokens, signed URLs, client content or stack traces. */
export type ErrorBody = {
  error: string;
  code?: string;
};

export type Handler = (req: Request) => Promise<Response>;

const JSON_HEADERS: Record<string, string> = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(body: unknown, status = 200, headers?: ConstructorParameters<typeof Headers>[0]): Response {
  const merged = new Headers(JSON_HEADERS);
  if (headers) new Headers(headers).forEach((value, name) => merged.set(name, value));
  return new Response(JSON.stringify(body), { status, headers: merged });
}

export function unauthorized(message = "Sign-in required"): Response {
  const body: ErrorBody = { error: message, code: "unauthorized" };
  return json(body, 401, { "www-authenticate": "Bearer" });
}

export function forbidden(message = "Not allowed"): Response {
  const body: ErrorBody = { error: message, code: "forbidden" };
  return json(body, 403);
}

/** Extract a bearer token from the Authorization header, or null. Does not validate it. */
export function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match?.[1] ?? null;
}
