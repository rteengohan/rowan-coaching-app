// Unit tests for the food step (Basil, Step 12 Wave 2). No network: the OFF client gets a fake fetch.
// Fixtures: tests/fixtures/off-3017620422003.json is a captured v3.6 response (trimmed). Inline
// products are fictional and use the OFF field names.
import { describe, expect, it } from "vitest";
import fixture from "../fixtures/off-3017620422003.json";
import { normalizeOffProduct, type NormalizedProduct } from "../../src/food/normalize.ts";
import {
  BAD_AMOUNT,
  CANNOT_CONVERT,
  computePortion,
  displayTotal,
  partitionByEstimate,
  sumFood,
} from "../../src/food/serving.ts";
import { OFF_USER_AGENT, lookupBarcode, type FetchLike } from "../../src/food/off-client.ts";

const NUTELLA = "3017620422003";
const FICTIONAL_FIZZ = "9900000000018";

function nutellaProduct(): NormalizedProduct {
  const p = normalizeOffProduct(fixture, NUTELLA);
  if (!p) throw new Error("fixture did not normalize");
  return p;
}

// Fictional per-100 ml drink, flat v3 shape (nutriments with _100ml keys).
const fizzBody = {
  status: "success",
  product: {
    code: FICTIONAL_FIZZ,
    product_name: "Juniper Fizz (fictional)",
    nutrition_data_per: "100ml",
    serving_size: "330 ml",
    serving_quantity: 330,
    serving_quantity_unit: "ml",
    nutriments: {
      "energy-kcal_100ml": 44,
      "carbohydrates_100ml": 10.6,
    },
  },
};

describe("normalizeOffProduct", () => {
  it("keeps unknown nutrients as null, never 0", () => {
    const p = normalizeOffProduct(
      {
        status: "success",
        product: {
          code: "9900000000025",
          product_name: "Example Oat Bar (fictional)",
          nutrition_data_per: "100g",
          nutriments: { "energy-kcal_100g": 410, "proteins_100g": "n/a" },
        },
      },
      "9900000000025",
    );
    expect(p?.per100g.energyKcal).toBe(410);
    expect(p?.per100g.protein).toBeNull();
    expect(p?.per100g.carbs).toBeNull();
    expect(p?.per100g.fat).toBeNull();
  });

  it("drops v3.6 estimates and reads manufacturer values, not value_computed", () => {
    const p = nutellaProduct();
    expect(p.per100g.energyKcal).toBe(539);
    expect(p.per100g.protein).toBe(6.3);
    expect(p.per100ml).toBeUndefined();
    expect(p.nutritionDataPer).toBe("100g");
  });

  it("takes the serving size from the v3.6 per-serving input set (unit g)", () => {
    const p = nutellaProduct();
    expect(p.servingQuantityG).toBe(15);
    expect(p.servingQuantityMl).toBeUndefined();
    expect(p.perServing?.energyKcal).toBe(80);
    expect(p.barcode).toBe(NUTELLA);
  });

  it("keeps a per-100 ml product per 100 ml and does not convert it to g (D28)", () => {
    const p = normalizeOffProduct(fizzBody, FICTIONAL_FIZZ);
    expect(p?.per100ml?.energyKcal).toBe(44);
    expect(p?.per100g.energyKcal).toBeNull();
    expect(p?.servingQuantityMl).toBe(330);
    expect(p?.servingQuantityG).toBeUndefined();
  });

  it("returns null for a body that is not a product payload", () => {
    expect(normalizeOffProduct({ status: "failure", result: { id: "product_not_found" } }, NUTELLA)).toBeNull();
    expect(normalizeOffProduct("<html>", NUTELLA)).toBeNull();
  });
});

describe("computePortion", () => {
  it("per-100 ml product with a g portion gives null and a reason", () => {
    const fizz = normalizeOffProduct(fizzBody, FICTIONAL_FIZZ);
    if (!fizz) throw new Error("fizz did not normalize");
    const r = computePortion(fizz, { amount: 100, unit: "g" });
    expect(r.nutrients).toEqual({ energyKcal: null, protein: null, carbs: null, fat: null });
    expect(r.reason).toBe(CANNOT_CONVERT);
  });

  it("scales per-100 g values: 75 g of the fixture is 404.25 kcal", () => {
    const r = computePortion(nutellaProduct(), { amount: 75, unit: "g" });
    expect(r.nutrients.energyKcal).toBeCloseTo(404.25, 6);
    expect(r.nutrients.protein).toBeCloseTo(4.725, 6);
    expect(r.reason).toBeUndefined();
  });

  it("uses the serving size only in g: 1 serving = 15 g = 80.85 kcal", () => {
    const r = computePortion(nutellaProduct(), { amount: 1, unit: "serving" });
    expect(r.nutrients.energyKcal).toBeCloseTo(80.85, 6);
  });

  it("uses ml with a per-100 ml product and scales it", () => {
    const fizz = normalizeOffProduct(fizzBody, FICTIONAL_FIZZ);
    if (!fizz) throw new Error("fizz did not normalize");
    expect(computePortion(fizz, { amount: 330, unit: "ml" }).nutrients.energyKcal).toBeCloseTo(145.2, 6);
    expect(computePortion(fizz, { amount: 1, unit: "serving" }).nutrients.energyKcal).toBeCloseTo(145.2, 6);
  });

  it("a serving of a g-declared product with only per-100 ml data gives null and a reason", () => {
    const fizzG = { ...nutellaProduct(), per100g: { energyKcal: null, protein: null, carbs: null, fat: null }, per100ml: { energyKcal: 44, protein: null, carbs: null, fat: null }, servingQuantityG: 15 };
    const r = computePortion(fizzG, { amount: 1, unit: "serving" });
    expect(r.nutrients.energyKcal).toBeNull();
    expect(r.reason).toBe(CANNOT_CONVERT);
  });

  it("rejects a zero or negative amount without a computed value", () => {
    const r = computePortion(nutellaProduct(), { amount: 0, unit: "g" });
    expect(r.nutrients.energyKcal).toBeNull();
    expect(r.reason).toBe(BAD_AMOUNT);
  });
});

describe("totals", () => {
  const entries = [
    { isEstimate: false, nutrients: { energyKcal: 100, protein: null, carbs: 5, fat: null } },
    { isEstimate: true, nutrients: { energyKcal: null, protein: 2, carbs: null, fat: 1 } },
  ];

  it("sums known values and counts unknowns, never adding unknown as 0", () => {
    const t = sumFood(entries);
    expect(t.items).toBe(2);
    expect(t.energyKcal).toEqual({ known: 100, unknown: 1 });
    expect(t.protein).toEqual({ known: 2, unknown: 1 });
    expect(displayTotal(t.energyKcal, "kcal")).toBe("≥ 100 kcal + 1 unknown");
  });

  it("separates estimates from logged entries", () => {
    const { logged, estimates } = partitionByEstimate(entries);
    expect(logged).toHaveLength(1);
    expect(estimates).toHaveLength(1);
    expect(sumFood(logged).energyKcal).toEqual({ known: 100, unknown: 0 });
    expect(sumFood(estimates).protein).toEqual({ known: 2, unknown: 0 });
  });
});

describe("lookupBarcode (fake fetch)", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("returns found with a product link and sends the User-Agent", async () => {
    const seen: Record<string, string>[] = [];
    const fake: FetchLike = async (_url, init) => {
      seen.push(init.headers);
      return json(fixture);
    };
    const r = await lookupBarcode(NUTELLA, { fetchImpl: fake });
    expect(r.status).toBe("found");
    expect(r.product?.per100g.energyKcal).toBe(539);
    expect(r.attribution.url).toBe(`https://world.openfoodfacts.org/product/${NUTELLA}`);
    expect(seen[0]?.["User-Agent"]).toBe(OFF_USER_AGENT);
  });

  it("returns not_found on HTTP 404 and not_found for product_not_found", async () => {
    const r404 = await lookupBarcode("0000000000017", { fetchImpl: async () => json({ status: "failure" }, 404) });
    expect(r404.status).toBe("not_found");
    const r200 = await lookupBarcode("0000000000017", {
      fetchImpl: async () => json({ status: "failure", result: { id: "product_not_found" } }),
    });
    expect(r200.status).toBe("not_found");
  });

  it("returns invalid without calling fetch", async () => {
    let calls = 0;
    const fake: FetchLike = async () => {
      calls += 1;
      return json(fixture);
    };
    for (const bad of ["abc", "1234567", "123456789012345", "", "30176 20422003"]) {
      const r = await lookupBarcode(bad, { fetchImpl: fake });
      expect(r.status).toBe("invalid");
    }
    expect(calls).toBe(0);
  });

  it("returns error when the request times out, without retrying", async () => {
    let calls = 0;
    const hang: FetchLike = (_url, init) => {
      calls += 1;
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
      });
    };
    const r = await lookupBarcode(NUTELLA, { fetchImpl: hang, timeoutMs: 20, backoffMs: 0 });
    expect(r.status).toBe("error");
    expect(r.product).toBeUndefined();
    expect(calls).toBe(1);
  });

  it("retries once on 503 and then succeeds (one result, two calls)", async () => {
    let calls = 0;
    const fake: FetchLike = async () => {
      calls += 1;
      return calls === 1 ? json({}, 503) : json(fixture);
    };
    const r = await lookupBarcode(NUTELLA, { fetchImpl: fake, backoffMs: 0 });
    expect(r.status).toBe("found");
    expect(calls).toBe(2);
  });

  it("does not retry other 4xx responses", async () => {
    let calls = 0;
    const fake: FetchLike = async () => {
      calls += 1;
      return json({}, 400);
    };
    const r = await lookupBarcode(NUTELLA, { fetchImpl: fake, backoffMs: 0 });
    expect(r.status).toBe("error");
    expect(calls).toBe(1);
  });
});
