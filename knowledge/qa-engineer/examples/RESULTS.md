# Example results — qa-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/qa-engineer/examples && node --test serving-math.test.mjs`: PASS (exit 0)

```
TAP version 13
# Subtest: per-100g math: 15 g of a 539 kcal/100g spread ≈ 80.85 kcal
ok 1 - per-100g math: 15 g of a 539 kcal/100g spread ≈ 80.85 kcal
  ---
  duration_ms: 1.701654
  type: 'test'
  ...
# Subtest: missing serving size → unknown, never 0
ok 2 - missing serving size → unknown, never 0
  ---
  duration_ms: 0.27477
  type: 'test'
  ...
# Subtest: serving_quantity used when present (330 ml can ≈ 145 kcal)
ok 3 - serving_quantity used when present (330 ml can ≈ 145 kcal)
  ---
  duration_ms: 0.1393
  type: 'test'
  ...
# Subtest: not-found barcode normalizes to found:false
ok 4 - not-found barcode normalizes to found:false
  ---
  duration_ms: 0.629053
  type: 'test'
  ...
# Subtest: kJ fallback when kcal missing
ok 5 - kJ fallback when kcal missing
  ---
  duration_ms: 0.178416
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50.298107
```

## Not run

| File | Why |
|---|---|
| `handoff.spec.ts.md` | The app doesn't exist yet; it runs once the app is built. |
| `device-checklist.md` | Needs real iPhone and Android devices. |
