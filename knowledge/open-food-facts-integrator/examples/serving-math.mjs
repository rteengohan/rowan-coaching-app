// Worked example: serving math with unknown-not-zero totals, using the real fixtures.
// Run: node knowledge/open-food-facts-integrator/examples/serving-math.mjs
// STEP 11 NOTE (D28): two lines below are superseded and wait for Basil's food step: (1) servings x serving_quantity
// must not turn ml into grams without product-specific mass/density/portion data; (2) the kJ/4.184 fallback is
// not adopted (owner decision Q19). Missing energy stays unknown (null), never zero.
import fs from "node:fs"; import { pathToFileURL } from "node:url"; import { normalizeOffV3 } from "./normalize-v3.mjs";
const load = c => normalizeOffV3(JSON.parse(fs.readFileSync(new URL(`./fixtures/${c}`, import.meta.url), "utf8")));
export function kcalFor(food, { grams = null, servings = null }) {
  if (grams == null && servings != null) {
    if (food.servingQuantity != null) grams = servings * food.servingQuantity;           // ml treated as g only after client confirms
    else if (food.perServing?.["energy-kcal"] != null) return servings * food.perServing["energy-kcal"];
    else return null;                                                                     // ask for grams
  }
  if (grams == null) return null;
  if (food.per100?.["energy-kcal"] != null) return food.per100["energy-kcal"] * grams / 100;
  if (food.per100?.["energy-kj"] != null) return food.per100["energy-kj"] / 4.184 * grams / 100;
  return null;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
const spread = load("3017624010701.json"), cola = load("5449000000996.json"), spread36 = load("3017620422003-v3.6.json");
const familyStew = { name: "Grandma's stew (manual)", per100: {}, perServing: {}, servingQuantity: null };  // fictional manual entry
const log = [
  ["spread, 15 g", kcalFor(spread, { grams: 15 })],
  ["spread, 1 serving (no serving size on label)", kcalFor(spread, { servings: 1 })],
  ["cola, 1 can (330 ml, confirmed ≈ g)", kcalFor(cola, { servings: 1 })],
  ["family stew, 1 bowl (no nutrition known)", kcalFor(familyStew, { servings: 1 })],
  ["v3.6 3017620422003, 75 g (expected 404.25)", kcalFor(spread36, { grams: 75 })],
  ["v3.6 3017620422003, 1 serving (15 g set)", kcalFor(spread36, { servings: 1 })],
];
let known = 0, unknown = 0;
for (const [label, k] of log) { console.log(`${label}: ${k == null ? "unknown" : (Math.round(k * 100) / 100) + " kcal"}`); k == null ? unknown++ : (known += k); }
console.log(`Daily total: ≥ ${Math.round(known)} kcal, ${unknown} item(s) unknown`);
}
