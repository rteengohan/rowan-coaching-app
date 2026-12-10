# Open Food Facts API v3

Sources, retrieved **2026-12-10**:
- https://openfoodfacts.github.io/openfoodfacts-server/api/ (v3.6 current, v2 deprecated, rate limits, User-Agent)
- https://openfoodfacts.github.io/openfoodfacts-server/api/tutorial-off-api/ (nutriment key pattern)
- https://openfoodfacts.github.io/openfoodfacts-server/api/ref-cheatsheet/ (`nutrition_data_per`, `fields=`)
- https://world.openfoodfacts.org/terms-of-use (ODbL/DbCL/CC BY-SA, attribution, not for medical use)
- **Live responses fetched 2026-12-10** for barcodes 3017624010701, 5449000000996 and 0000000000017 (saved in `../examples/fixtures/`)

## Request
`GET https://world.openfoodfacts.org/api/v3/product/{barcode}.json?fields=code,product_name,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,no_nutrition_data,nutriments`
with header `User-Agent: RowanCoaching/0.1 (<public contact — open question Q3>)`.

## Response envelope (verified live)
- **Found:** HTTP 200 `{code, errors:[], warnings:[], status:"success", result:{id:"product_found"}, product:{...}}`
- **Not found:** HTTP **404** `{status:"failure", result:{id:"product_not_found"}, errors:[...], warnings:[{message:{id:"different_normalized_product_code"}}]}`. The code is normalized (`0000000000017` → `00000017`).
- **Fields absent, not null:** 3017624010701 has **no** `serving_size` or `serving_quantity`. 5449000000996 has `serving_quantity: 330`, `serving_quantity_unit: "ml"` and `*_serving` nutrients.
- `nutriments` keys: `<n>_100g`, `<n>_serving`, `<n>_unit`, `<n>_value`, for example `energy-kcal_100g`, `energy-kj_100g`, `proteins_100g`, `carbohydrates_100g`, `fat_100g`, `sugars_100g`, `salt_100g`, `sodium_100g`.

## Rules
- 15 product reads/min/IP and 10 searches/min. No search-as-you-type.
- Back off on 429/5xx, and don't retry other 4xx errors.
- Read-only: never write to OFF (writes need auth and belong on staging `world.openfoodfacts.net`).
- Attribution: name Open Food Facts, the licence, and link to the product page.
