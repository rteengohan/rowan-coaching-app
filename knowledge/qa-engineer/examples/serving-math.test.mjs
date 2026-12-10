// Worked example: unit tests for the serving math using real OFF fixtures.
// Run: node --test knowledge/qa-engineer/examples/serving-math.test.mjs
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { normalizeOffV3 } from "../../open-food-facts-integrator/examples/normalize-v3.mjs";
import { kcalFor } from "../../open-food-facts-integrator/examples/serving-math.mjs";
const fx = f => normalizeOffV3(JSON.parse(fs.readFileSync(new URL(`../../open-food-facts-integrator/examples/fixtures/${f}`, import.meta.url), "utf8")));
test("per-100g math: 15 g of a 539 kcal/100g spread ≈ 80.85 kcal", () => assert.equal(Math.round(kcalFor(fx("3017624010701.json"), { grams: 15 }) * 100) / 100, 80.85));
test("missing serving size → unknown, never 0", () => assert.equal(kcalFor(fx("3017624010701.json"), { servings: 1 }), null));
test("serving_quantity used when present (330 ml can ≈ 145 kcal)", () => assert.equal(Math.round(kcalFor(fx("5449000000996.json"), { servings: 1 })), 145));
test("not-found barcode normalizes to found:false", () => assert.deepEqual(fx("0000000000017-not-found.json"), { found: false, code: "00000017", reason: "product_not_found" }));
test("v3.6 nutrition: 75 g of 3017620422003 = 404.25 kcal (matches Rowan's independent check)", () =>
  assert.equal(kcalFor(fx("3017620422003-v3.6.json"), { grams: 75 }), 404.25));
test("v3.6 uses declared value (539), not value_computed (533.3)", () => assert.equal(fx("3017620422003-v3.6.json").per100["energy-kcal"], 539));
test("v3.6 estimates are excluded from totals by default (Q16)", () => assert.ok(fx("3017620422003-v3.6.json").estimatesExcluded.includes("calcium")));
test("kJ fallback when kcal missing", () => assert.equal(Math.round(kcalFor({ per100: { "energy-kcal": null, "energy-kj": 418.4 } }, { grams: 100 })), 100));
