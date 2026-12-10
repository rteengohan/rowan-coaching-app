---
name: food-serving-math
description: "Use for food logging calculations: OFF v3 nutriments, servings vs grams, unknown-not-zero totals, no ml-to-g without product-specific support."
---

# Food serving math

- **Per-100 g first:** `kcal = energy-kcal_100g × grams / 100`.
  - Otherwise `energy-kcal_serving × servings`.
  - Otherwise **unknown**. A kJ÷4.184 estimate is **not adopted**: it's an owner decision (Q19, D28).
- `grams = servings × serving_quantity` when the client chooses servings **and `serving_quantity_unit` is `g`**. `serving_quantity` is **absent** on many products (verified 2026-12-10: barcode 3017624010701 has none), so ask for grams then.
- `serving_quantity_unit` may be `ml`. **Never convert ml to g** without supported product-specific mass, density or a portion conversion (D28). Otherwise ask for grams or use per-serving values.
- A missing nutrient stays `null`. Daily totals show "≥ X kcal, N items unknown". Round only for display.
- Store a nutrient snapshot with each log entry.
- **v3.6 `nutrition` schema** (verified 2026-12-10): read `aggregated_set.nutrients.<n>.value` where `source` is `manufacturer` or `packaging`.
  - Ignore `value_computed` as the declared value (for barcode 3017620422003: `value 539` vs `value_computed 533.3`).
  - `source: "estimate"` (modifier `~`) is labelled "≈ estimate" and not counted in totals by default (Q16).
  - The serving size can come from an `input_sets` entry with `per: "serving"` (`per_quantity`, `per_unit`).
  - Reference check: 75 g × 539/100 = **404.25 kcal**.
- Worked, runnable examples: `knowledge/open-food-facts-integrator/examples/`.
