/*
 * GET /api/food?barcode=<8-14 digits>. Owner: Basil (Step 12, Wave 2).
 *
 * Keyless read-only proxy to Open Food Facts. The logic lives in src/food/off-client.ts.
 * This wrapper only maps the result to HTTP status and cache headers. It forwards no client
 * headers and logs nothing. Every response is JSON, including errors.
 *
 * Caching: found = public, max-age 86400 (1 day). not_found = public, max-age 300 (short).
 * invalid and error are never cached.
 */
import { lookupBarcode, type LookupResult } from "../../src/food/off-client.ts";

export const config = { path: "/api/food", method: "GET" };

const HTTP_STATUS: Record<LookupResult["status"], number> = {
  found: 200,
  not_found: 200,
  invalid: 400,
  error: 502,
};

const CACHE_CONTROL: Record<LookupResult["status"], string> = {
  found: "public, max-age=86400",
  not_found: "public, max-age=300",
  invalid: "no-store",
  error: "no-store",
};

export default async (req: Request): Promise<Response> => {
  const barcode = new URL(req.url).searchParams.get("barcode") ?? "";
  const result = await lookupBarcode(barcode);
  return new Response(JSON.stringify(result), {
    status: HTTP_STATUS[result.status],
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": CACHE_CONTROL[result.status],
    },
  });
};
