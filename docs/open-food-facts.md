# Open Food Facts: fields, serving math and attribution

*Checked 2026-12-10 · Live v3 responses verified 2026-12-10 (see `knowledge/open-food-facts-integrator/examples/fixtures/`)*

## Why Open Food Facts

The class's API directory (https://mcp-api.netlify.app/) is the course's catalogue of free and keyless APIs. Open Food Facts (OFF) is the project's one real external data API, used for barcode-based food logging. OFF reads need no key.

## API version (important change)

- **v3 (latest v3.6) is the current, recommended version. v2 is deprecated** but still supported. New integrations should use v3 ([API intro](https://openfoodfacts.github.io/openfoodfacts-server/api/)).
- Product read: `GET https://world.openfoodfacts.org/api/v3/product/{barcode}` (the docs' example uses `/api/v3.6/product/{barcode}.json`). Limit the payload with `?fields=...`.
- Search is v2 only (`/api/v2/search`), and full-text search is not in v2/v3. We don't need search, because our flow is barcode-first with manual entry as the fallback.
- **Staging** is `https://world.openfoodfacts.net` with HTTP basic auth `off:off`. OFF asks that testing *writes* go there. We only read, and we never write to OFF.
- **Verified live on 2026-12-10** (fetched through a web-scraping service, because this container's network blocks openfoodfacts.org):
  - Found → HTTP 200 `{status:"success", result:{id:"product_found"}, product:{…}, errors:[], warnings:[]}`.
  - Not found → **HTTP 404** `{status:"failure", result:{id:"product_not_found"}, errors:[…]}`.
  - Barcodes are normalized (`0000000000017` → `00000017`).

## v3.6 `nutrition` schema: two separate live checks of barcode 3017620422003

| | Who ran it | When | Request | Result |
|---|---|---|---|---|
| **A** | **Rowan**, independently, outside this workspace (reported to the team, not reproduced from that check) | 2026-12-10 (as reported) | `https://world.openfoodfacts.org/api/v3.6/product/3017620422003?fields=code,product_name,nutrition` | Nutella, manufacturer energy **539 kcal/100 g**, so **404.25 kcal for 75 g** |
| **B** | **This agent session**, through a web-scraping service (this container's network blocks openfoodfacts.org) | 2026-12-10 | the same URL | HTTP 200, `status: "success"`, `result.id: "product_found"`. Product keys are `code`, `nutrition` and `product_name`. A trimmed copy is saved as `knowledge/open-food-facts-integrator/examples/fixtures/3017620422003-v3.6.json`. |

What check B shows about the v3.6 shape:
- `nutrition.aggregated_set` has `per: "100g"` and `preparation: "as_sold"`. Each `nutrients.<name>` is `{ value, unit, source, source_per, source_index, value_computed?, modifier? }`.
  - `energy-kcal`: `value 539`, `source "manufacturer"`, `value_computed 533.3`. **Use `value`**, because `value_computed` is OFF's recalculation, not the label.
  - Manufacturer values for protein 6.3, carbs 57.5, fat 30.9, sugars 56.3 and salt 0.107 g per 100 g. Fiber comes from `packaging`.
- `nutrition.input_sets` holds 4 sets: manufacturer per 100 g, manufacturer **per serving (15 g → 80 kcal)**, packaging per 100 g, and an **estimate** from ingredients (`source: "estimate"`, `modifier "~"`, 521 kcal).
  - Many micronutrients in the aggregated set are estimates too. Label estimates, and by default don't count them in totals (Q16).
- 75 g × 539 / 100 = **404.25 kcal** matches check A (the runnable test is in `knowledge/qa-engineer/examples/serving-math.test.mjs`).
- Our earlier v3 checks used `/api/v3/` with the flat `nutriments` object (barcodes 3017624010701 and 5449000000996). Both shapes are supported by the example normalizer.

## Rules we must follow

| Rule | Source |
|---|---|
| Send a custom `User-Agent` of the form `AppName/Version (ContactEmail)` | API intro, Authentication |
| Product reads are limited to **15 req/min per IP**; search to 10/min. Don't build search-as-you-type. Excess can lead to an IP ban. | API intro, Rate limits |
| Retry 429/5xx with exponential backoff and jitter, cap the retries, and don't retry other 4xx errors | API intro |
| Data comes with no accuracy guarantee and "must not be used for medical purposes" | [Terms of use](https://world.openfoodfacts.org/terms-of-use) |
| OFF asks re-users to fill in its API usage form | API intro |

## Fields we request

`code, product_name, brands, quantity, serving_size, serving_quantity, nutrition_data_per, no_nutrition_data, nutriments, image_front_small_url`

`nutriments` keys follow the pattern `<nutrient>_100g`, `<nutrient>_serving`, `<nutrient>_unit` and `<nutrient>_value`, for example `energy-kcal_100g`, `carbohydrates_100g`, `sugars_100g` and `sugars_unit` ([tutorial](https://openfoodfacts.github.io/openfoodfacts-server/api/tutorial-off-api/)). We use `energy-kcal`, `proteins`, `carbohydrates`, `fat`, `fiber` and `salt`/`sodium`. `nutrition_data_per` is `100g` or `serving`, and `no_nutrition_data=on` means the label shows no nutrition facts ([cheatsheet](https://openfoodfacts.github.io/openfoodfacts-server/api/ref-cheatsheet/)). `serving_quantity` (number) and `serving_quantity_unit` (`g` or `ml`) are confirmed live, but they are **absent** when the label gives no serving. For example, 3017624010701 has none, while 5449000000996 has `330` `ml` plus `*_serving` nutrients.

## Serving math (pure function, unit-tested)

```
grams_eaten = servings × serving_quantity     (if the client picks servings and serving_quantity is known)
            = grams entered directly          (otherwise)

kcal = energy-kcal_100g × grams_eaten / 100
       else energy-kcal_serving × servings     (only when that's all we have)
       else UNKNOWN                            (Step 11, D28: a kJ÷4.184 estimate is NOT adopted; owner decision Q19)
```

- **Missing never becomes zero.** A missing nutrient stays `null` and shows as "unknown". Daily totals show "≥ X kcal + N items unknown" rather than a false total.
- Liquids: OFF labels many drinks per 100 ml. **No ml→g conversion** without supported product-specific mass, density or a portion conversion (Step 11, D28). Otherwise ask for grams, or use per-serving values.
- Round only for display (kcal to the nearest 1, macros to 0.1 g). Store unrounded values.
- Store a **snapshot** of the nutrients used with each log entry, so later OFF edits don't rewrite history.
- Manual, family and cultural meals use the same entry shape with `source: "manual"` and any subset of nutrients known.

## Attribution and licence

- The database is under the **ODbL**, its contents under the **DbCL**, and product images under **CC BY-SA**. Images may carry third-party rights such as trademarks or packaging design ([terms](https://world.openfoodfacts.org/terms-of-use)).
- We must **name Open Food Facts, mention the licence, and link** to https://openfoodfacts.org or the product page wherever OFF data appears. Plan: a "Data: Open Food Facts (ODbL)" line with the product link on each OFF-sourced item, plus an About/Credits entry.
- **Share-alike** applies to derivative databases we publish. We don't publish one, and per-client logs stay private. If that ever changes, revisit (not legal advice).

## Integration decision

A Netlify Function `/api/food/:barcode` proxies reads. It sets the required User-Agent, normalizes v3 into our shape, and caches results (the response is cacheable, and OFF asks for caching). The browser can't reliably set `User-Agent`. At class scale, one shared server IP stays well under 15/min. Revisit for the pilot (see [decisions.md](decisions.md)).
