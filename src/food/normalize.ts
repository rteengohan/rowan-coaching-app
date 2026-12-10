/*
 * Normalize an Open Food Facts product (v3 flat `nutriments` or v3.6 `nutrition`) into our
 * shape. Owner: Basil (Step 12, Wave 2).
 *
 * Rules:
 * - Unknown is `null`, never 0 (D10, D28). A missing or non-numeric value stays null.
 * - Estimated values (`source: "estimate"` in v3.6) are treated as unknown, so they never
 *   enter a total by default (Q16).
 * - Declared per-100 ml data stays per 100 ml. Nothing here converts ml to g (D28).
 * - No kJ/4.184 fallback (Q19 is still an owner decision).
 * - Pure: no fetch, no I/O. Input is untrusted, so every field is narrowed before use.
 *
 * Sources (retrieved 2026-12-10): knowledge/open-food-facts-integrator/docs/off-api-v3.md;
 * fixture tests/fixtures/off-3017620422003.json (captured v3.6 response, trimmed).
 */

export type NutritionBasis = "100g" | "100ml" | "serving";

export interface NutrientSet {
  energyKcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

export interface NormalizedProduct {
  barcode: string;
  name: string | null;
  brand?: string;
  quantity?: string;
  servingSize?: string;
  /** Serving size in grams, only when OFF declares the serving unit as `g`. */
  servingQuantityG?: number;
  /** Serving size in ml, only when OFF declares the serving unit as `ml`. Never converted. */
  servingQuantityMl?: number;
  /** Per 100 g. All null when the declared basis is per 100 ml. */
  per100g: NutrientSet;
  /** Present only when the product data is declared per 100 ml (D28). */
  per100ml?: NutrientSet;
  /** Per serving, when OFF has a per-serving set (manufacturer values). */
  perServing?: NutrientSet;
  nutritionDataPer?: NutritionBasis;
}

type Json = Record<string, unknown>;

const BASES: readonly NutritionBasis[] = ["100g", "100ml", "serving"];

function isObj(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Finite, non-negative number from a number or numeric string; anything else is null. */
export function toNumber(v: unknown): number | null {
  let n: number;
  if (typeof v === "number") n = v;
  else if (typeof v === "string" && v.trim() !== "") n = Number(v);
  else return null;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

export function emptyNutrients(): NutrientSet {
  return { energyKcal: null, protein: null, carbs: null, fat: null };
}

export function hasAnyNutrient(set: NutrientSet | undefined): boolean {
  return set !== undefined && Object.values(set).some((v) => v !== null);
}

function basisOf(v: unknown): NutritionBasis | undefined {
  const s = str(v);
  return s !== undefined && (BASES as readonly string[]).includes(s) ? (s as NutritionBasis) : undefined;
}

/** v3.6: value from a manufacturer or packaging entry. Estimates and value_computed are never used. */
function v36Value(nutrients: Json, key: string): number | null {
  const entry = nutrients[key];
  if (!isObj(entry) || entry.source === "estimate") return null;
  return toNumber(entry.value);
}

function v36Set(nutrients: Json): NutrientSet {
  return {
    energyKcal: v36Value(nutrients, "energy-kcal"),
    protein: v36Value(nutrients, "proteins"),
    carbs: v36Value(nutrients, "carbohydrates"),
    fat: v36Value(nutrients, "fat"),
  };
}

/** v3.6 input set (per serving or per 100 g): same keys, nested `value`, estimates dropped. */
function v36InputSetValues(nutrients: Json): NutrientSet {
  const pick = (key: string): number | null => {
    const e = nutrients[key];
    if (!isObj(e) || e.modifier === "~") return null;
    return toNumber(e.value);
  };
  return {
    energyKcal: pick("energy-kcal"),
    protein: pick("proteins"),
    carbs: pick("carbohydrates"),
    fat: pick("fat"),
  };
}

/** v3 flat `nutriments`: keys are `<name>_<suffix>` with suffix 100g, 100ml or serving. */
function flatSet(n: Json, suffix: string): NutrientSet {
  return {
    energyKcal: toNumber(n[`energy-kcal_${suffix}`]),
    protein: toNumber(n[`proteins_${suffix}`]),
    carbs: toNumber(n[`carbohydrates_${suffix}`]),
    fat: toNumber(n[`fat_${suffix}`]),
  };
}

/**
 * Normalize an OFF v3 / v3.6 response body (`{status, product}`) for one barcode.
 * Returns null when the body is not a product payload.
 */
export function normalizeOffProduct(body: unknown, requestedBarcode: string): NormalizedProduct | null {
  if (!isObj(body) || body.status !== "success" || !isObj(body.product)) return null;
  const p = body.product;
  const code = str(p.code) ?? requestedBarcode;
  const nutrition = isObj(p.nutrition) ? p.nutrition : undefined;
  const agg = nutrition && isObj(nutrition.aggregated_set) ? nutrition.aggregated_set : undefined;

  // Declared basis: the v3.6 aggregated set when present, otherwise the flat v3 field.
  const basis = basisOf(agg?.per) ?? basisOf(p.nutrition_data_per);

  const out: NormalizedProduct = {
    barcode: code,
    name: str(p.product_name) ?? null,
    per100g: emptyNutrients(),
  };
  const brand = str(p.brands);
  const quantity = str(p.quantity);
  const servingSize = str(p.serving_size);
  if (brand) out.brand = brand;
  if (quantity) out.quantity = quantity;
  if (servingSize) out.servingSize = servingSize;

  // Serving set: the first manufacturer or packaging per-serving input set (not an estimate).
  const inputSets = nutrition && Array.isArray(nutrition.input_sets) ? nutrition.input_sets : [];
  const servingSet = inputSets.find(
    (s): s is Json => isObj(s) && s.per === "serving" && s.source !== "estimate" && isObj(s.nutrients),
  );

  if (agg && isObj(agg.nutrients)) {
    // v3.6
    const values = v36Set(agg.nutrients);
    if (basis === "100ml") out.per100ml = values;
    else out.per100g = values;
  } else {
    // v3 flat
    const n = isObj(p.nutriments) ? p.nutriments : {};
    if (basis === "100ml") {
      out.per100ml = flatSet(n, "100ml");
    } else {
      out.per100g = flatSet(n, "100g");
      // Only when nothing declares a basis and no 100 g values exist, fall back to per 100 ml.
      if (basis === undefined && !hasAnyNutrient(out.per100g)) {
        const ml = flatSet(n, "100ml");
        if (hasAnyNutrient(ml)) out.per100ml = ml;
      }
    }
    const serving = flatSet(n, "serving");
    if (hasAnyNutrient(serving)) out.perServing = serving;
  }

  if (agg && servingSet && isObj(servingSet.nutrients)) {
    const values = v36InputSetValues(servingSet.nutrients);
    if (hasAnyNutrient(values)) out.perServing = values;
  }

  // Serving size: product fields first, then the v3.6 per-serving input set.
  const qty = toNumber(p.serving_quantity) ?? (servingSet ? toNumber(servingSet.per_quantity) : null);
  const unit = str(p.serving_quantity_unit) ?? (servingSet ? str(servingSet.per_unit) : undefined);
  if (qty !== null && qty > 0) {
    if (unit === "g") out.servingQuantityG = qty;
    else if (unit === "ml") out.servingQuantityMl = qty;
  }

  if (basis) out.nutritionDataPer = basis;
  return out;
}
