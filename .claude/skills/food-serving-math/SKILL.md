---
name: food-serving-math
description: "Use for food logging calculations: OFF v3 nutriments, servings vs grams, kJ fallback, unknown-not-zero totals."
---

# Food serving math

- **Per-100 g first:** `kcal = energy-kcal_100g × grams / 100`.
  - Otherwise `energy-kcal_serving × servings`.
  - Otherwise `energy-kj_100g / 4.184 × grams / 100`.
  - Otherwise **unknown**.
- `grams = servings × serving_quantity` when the client chooses servings. `serving_quantity` is **absent** on many products (verified 2026-12-10: barcode 3017624010701 has none), so ask for grams then.
- `serving_quantity_unit` may be `ml`. Treat 1 ml ≈ 1 g only after the client confirms.
- A missing nutrient stays `null`. Daily totals show "≥ X kcal, N items unknown". Round only for display.
- Store a nutrient snapshot with each log entry.
- Worked, runnable examples: `knowledge/open-food-facts-integrator/examples/`.
