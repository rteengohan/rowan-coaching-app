/*
 * Serving math for a confirmed portion, plus unknown-aware totals. Owner: Basil (Step 12, Wave 2).
 *
 * Rules (D10, D28, skill food-serving-math):
 * - Per-100 values come first. kcal = per100 × grams / 100 (or ml / 100 for per-100 ml data).
 * - Per-serving values are used only when no per-100 route applies.
 * - ml is never converted to g, or g to ml. A mismatch returns null with a reason.
 * - A missing nutrient stays null. Totals add up known values and count unknowns.
 *   Unknown is never treated as 0.
 * - Round only for display. The functions here store unrounded numbers.
 */
import type { FoodNutrients, PortionUnit } from "../domain/types.ts";
import { emptyNutrients, hasAnyNutrient, type NormalizedProduct, type NutrientSet } from "./normalize.ts";

export interface Portion {
  amount: number;
  unit: PortionUnit;
}

export interface PortionResult {
  nutrients: FoodNutrients;
  /** Set when the nutrients are null for a reason the client should see. */
  reason?: string;
}

export const CANNOT_CONVERT = "Can't convert ml↔g for this product";
export const NO_DATA = "No nutrition values for this product.";
export const NO_SERVING_SIZE = "Serving size unknown. Enter grams or ml instead.";
export const BAD_AMOUNT = "Enter an amount above 0.";

function scale(set: NutrientSet | undefined, factor: number): FoodNutrients {
  if (!set) return emptyNutrients();
  const m = (v: number | null): number | null => (v === null ? null : v * factor);
  return {
    energyKcal: m(set.energyKcal),
    protein: m(set.protein),
    carbs: m(set.carbs),
    fat: m(set.fat),
  };
}

function unknownWith(reason: string): PortionResult {
  return { nutrients: emptyNutrients(), reason };
}

/** Nutrients for a portion of one normalized product. Pure. */
export function computePortion(product: NormalizedProduct, portion: Portion): PortionResult {
  const { amount, unit } = portion;
  if (!Number.isFinite(amount) || amount <= 0) return unknownWith(BAD_AMOUNT);
  const g = product.servingQuantityG;
  const ml = product.servingQuantityMl;
  const has100g = hasAnyNutrient(product.per100g);
  const has100ml = hasAnyNutrient(product.per100ml);
  const hasServing = hasAnyNutrient(product.perServing);

  if (unit === "g") {
    if (has100g) return { nutrients: scale(product.per100g, amount / 100) };
    if (has100ml) return unknownWith(CANNOT_CONVERT);
    if (hasServing && g) return { nutrients: scale(product.perServing, amount / g) };
    return unknownWith(NO_DATA);
  }

  if (unit === "ml") {
    if (has100ml && product.per100ml) return { nutrients: scale(product.per100ml, amount / 100) };
    if (has100g) return unknownWith(CANNOT_CONVERT);
    if (hasServing && ml) return { nutrients: scale(product.perServing, amount / ml) };
    return unknownWith(NO_DATA);
  }

  // unit === "serving": the serving size is used only in its own unit.
  if (g && has100g) return { nutrients: scale(product.per100g, (amount * g) / 100) };
  if (ml && product.per100ml && has100ml) return { nutrients: scale(product.per100ml, (amount * ml) / 100) };
  if (ml && has100g) return unknownWith(CANNOT_CONVERT);
  if (g && has100ml) return unknownWith(CANNOT_CONVERT);
  if (hasServing) return { nutrients: scale(product.perServing, amount) };
  if (!g && !ml) return unknownWith(NO_SERVING_SIZE);
  return unknownWith(NO_DATA);
}

export interface NutrientTotal {
  /** Sum of the known values only. */
  known: number;
  /** How many entries had this nutrient unknown. */
  unknown: number;
}

export interface FoodTotals {
  items: number;
  energyKcal: NutrientTotal;
  protein: NutrientTotal;
  carbs: NutrientTotal;
  fat: NutrientTotal;
}

const KEYS = ["energyKcal", "protein", "carbs", "fat"] as const;

/** Totals over a list of entries. Unknown is counted, never added as 0. */
export function sumFood(entries: ReadonlyArray<{ nutrients: FoodNutrients }>): FoodTotals {
  const t: FoodTotals = {
    items: entries.length,
    energyKcal: { known: 0, unknown: 0 },
    protein: { known: 0, unknown: 0 },
    carbs: { known: 0, unknown: 0 },
    fat: { known: 0, unknown: 0 },
  };
  for (const e of entries) {
    for (const k of KEYS) {
      const v = e.nutrients[k];
      if (v === null) t[k].unknown += 1;
      else t[k].known += v;
    }
  }
  return t;
}

/** Split entries into logged (from a label or OFF) and estimates. Order is kept. */
export function partitionByEstimate<T extends { isEstimate: boolean }>(entries: readonly T[]): { logged: T[]; estimates: T[] } {
  const logged: T[] = [];
  const estimates: T[] = [];
  for (const e of entries) (e.isEstimate ? estimates : logged).push(e);
  return { logged, estimates };
}

/** One nutrient for display: "Unknown", or the value rounded for display only. */
export function displayValue(v: number | null, unit: string, digits = 0): string {
  if (v === null) return "Unknown";
  const f = 10 ** digits;
  return `${Math.round(v * f) / f} ${unit}`;
}

/** A total for display: "≥ 404 kcal + 1 unknown" when any entry is unknown. */
export function displayTotal(t: NutrientTotal, unit: string, digits = 0): string {
  const f = 10 ** digits;
  const value = `${Math.round(t.known * f) / f} ${unit}`;
  return t.unknown > 0 ? `≥ ${value} + ${t.unknown} unknown` : value;
}
