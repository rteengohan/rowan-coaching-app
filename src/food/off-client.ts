/*
 * Open Food Facts read-only client (keyless). Owner: Basil (Step 12, Wave 2).
 *
 * - GET only. We never write to Open Food Facts.
 * - Outbound headers are an allowlist: User-Agent and Accept. No client IP, cookie, referer
 *   or auth header is ever forwarded (Basil's privacy rule).
 * - One overall timeout (6 s by default) covers every attempt and backoff.
 * - Retries: at most 2 attempts, only on 429, 5xx or a network error (not on timeout, not on
 *   other 4xx), with exponential backoff and jitter (idempotent-retries skill).
 * - `fetchImpl` is injectable, so unit tests never touch the network.
 *
 * Sources (retrieved 2026-12-10): knowledge/open-food-facts-integrator/docs/off-api-v3.md
 * (v3.6 is the current version; v2 is deprecated; 15 product reads per minute per IP).
 */
import { normalizeOffProduct, type NormalizedProduct } from "./normalize.ts";

export const OFF_USER_AGENT = "RowanCoaching/0.1 (https://github.com/rteengohan/rowan-coaching-app)";
export const OFF_ORIGIN = "https://world.openfoodfacts.org";
/** Field allowlist (docs/open-food-facts.md, "Fields we request"). No images. */
export const OFF_FIELDS = [
  "code",
  "product_name",
  "brands",
  "quantity",
  "serving_size",
  "serving_quantity",
  "serving_quantity_unit",
  "nutrition_data_per",
  "no_nutrition_data",
  "nutrition",
  "nutriments",
].join(",");
export const LOOKUP_TIMEOUT_MS = 6000;

export type LookupStatus = "found" | "not_found" | "invalid" | "error";

export interface Attribution {
  name: string;
  licence: string;
  url: string;
}

export interface LookupResult {
  status: LookupStatus;
  product?: NormalizedProduct;
  source: "open-food-facts";
  attribution: Attribution;
}

export type FetchLike = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<Response>;

export interface LookupOptions {
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  maxAttempts?: number;
  /** Base backoff in ms. 0 in tests. */
  backoffMs?: number;
  random?: () => number;
}

export function isValidBarcode(barcode: string): boolean {
  return /^\d{8,14}$/.test(barcode);
}

export function attributionFor(barcode?: string): Attribution {
  return {
    name: "Open Food Facts",
    licence: "ODbL (database) · DbCL (contents)",
    url: barcode ? `${OFF_ORIGIN}/product/${barcode}` : OFF_ORIGIN,
  };
}

function result(status: LookupStatus, barcode?: string, product?: NormalizedProduct): LookupResult {
  const out: LookupResult = { status, source: "open-food-facts", attribution: attributionFor(barcode) };
  if (product) out.product = product;
  return out;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Look up one barcode. Never throws: every failure becomes `status: "error"`. */
export async function lookupBarcode(rawBarcode: string, opts: LookupOptions = {}): Promise<LookupResult> {
  const barcode = rawBarcode.trim();
  if (!isValidBarcode(barcode)) return result("invalid");

  const fetchImpl: FetchLike = opts.fetchImpl ?? ((url, init) => fetch(url, init));
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 2);
  const backoffMs = opts.backoffMs ?? 400;
  const random = opts.random ?? Math.random;
  const url = `${OFF_ORIGIN}/api/v3.6/product/${encodeURIComponent(barcode)}?fields=${OFF_FIELDS}`;
  const headers = { "User-Agent": OFF_USER_AGENT, Accept: "application/json" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? LOOKUP_TIMEOUT_MS);
  const delay = (attempt: number): number => backoffMs * 2 ** (attempt - 1) + Math.floor(random() * backoffMs);

  try {
    for (let attempt = 1; ; attempt++) {
      let res: Response;
      try {
        res = await fetchImpl(url, { headers, signal: controller.signal });
      } catch {
        // Timeout or abort is final. A network error may be retried once.
        if (controller.signal.aborted || attempt >= maxAttempts) return result("error", barcode);
        await sleep(delay(attempt));
        if (controller.signal.aborted) return result("error", barcode);
        continue;
      }

      if (res.status === 404) {
        void res.body?.cancel().catch(() => undefined);
        return result("not_found", barcode);
      }
      if (res.status === 429 || res.status >= 500) {
        void res.body?.cancel().catch(() => undefined);
        if (attempt >= maxAttempts || controller.signal.aborted) return result("error", barcode);
        await sleep(delay(attempt));
        if (controller.signal.aborted) return result("error", barcode);
        continue;
      }
      // Other non-2xx responses are our request's fault: fix it, do not retry.
      if (!res.ok) return result("error", barcode);

      let body: unknown;
      try {
        body = await res.json();
      } catch {
        return result("error", barcode);
      }
      const product = normalizeOffProduct(body, barcode);
      if (product) return result("found", product.barcode, product);
      const id = (body as { result?: { id?: unknown } } | null)?.result?.id;
      if (id === "product_not_found") return result("not_found", barcode);
      return result("error", barcode);
    }
  } catch {
    return result("error", barcode);
  } finally {
    clearTimeout(timer);
  }
}
