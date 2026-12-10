# Example results — open-food-facts-integrator

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/open-food-facts-integrator/examples && node normalize-v3.mjs`: PASS (exit 0)

```
0000000000017-not-found.json → {"found":false,"reason":"product_not_found"}
3017624010701.json → {"found":true,"name":"Nutella","servingQuantity":null,"servingUnit":null,"kcal100":539,"kcalServing":null}
5449000000996.json → {"found":true,"name":"Coca-Cola Original","servingQuantity":330,"servingUnit":"ml","kcal100":44,"kcalServing":145}
```

## `cd knowledge/open-food-facts-integrator/examples && node serving-math.mjs`: PASS (exit 0)

```
spread, 15 g: 81 kcal
spread, 1 serving (no serving size on label): unknown
cola, 1 can (330 ml, confirmed ≈ g): 145 kcal
family stew, 1 bowl (no nutrition known): unknown
Daily total: ≥ 226 kcal, 2 item(s) unknown
```

## Not run

| File | Why |
|---|---|
| `attribution.md` | UI copy example. |
