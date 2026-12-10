// Worked example: normalize real OFF v3 responses into our food entry shape. Unknown stays null.
// Run: node knowledge/open-food-facts-integrator/examples/normalize-v3.mjs
import fs from "node:fs"; import { pathToFileURL } from "node:url";
const N = ["energy-kcal", "energy-kj", "proteins", "carbohydrates", "fat", "sugars", "salt"];
export function normalizeOffV3(j) {
  if (j.status !== "success" || !j.product) return { found: false, code: j.code, reason: j.result?.id ?? "unknown" };
  const p = j.product, n = p.nutriments ?? {}, num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    found: true, code: p.code ?? j.code, name: p.product_name ?? null, brand: p.brands ?? null,
    servingQuantity: num(p.serving_quantity), servingUnit: p.serving_quantity_unit ?? null, servingLabel: p.serving_size ?? null,
    per100: Object.fromEntries(N.map(k => [k, num(n[`${k}_100g`])])),
    perServing: Object.fromEntries(N.map(k => [k, num(n[`${k}_serving`])])),
    source: { name: "Open Food Facts", licence: "ODbL", url: `https://world.openfoodfacts.org/product/${p.code ?? j.code}` },
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
const dir = new URL("./fixtures/", import.meta.url);
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
  const out = normalizeOffV3(JSON.parse(fs.readFileSync(new URL(f, dir), "utf8")));
  console.log(f, "→", JSON.stringify({ found: out.found, name: out.name, servingQuantity: out.servingQuantity, servingUnit: out.servingUnit, kcal100: out.per100?.["energy-kcal"], kcalServing: out.perServing?.["energy-kcal"], reason: out.reason }));
}
}
