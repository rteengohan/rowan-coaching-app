# Example results — qa-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/qa-engineer/examples && node --test serving-math.test.mjs`: PASS (exit 0)

```
TAP version 13
# Subtest: per-100g math: 15 g of a 539 kcal/100g spread ≈ 80.85 kcal
ok 1 - per-100g math: 15 g of a 539 kcal/100g spread ≈ 80.85 kcal
  ---
  duration_ms: 1.952319
  type: 'test'
  ...
# Subtest: missing serving size → unknown, never 0
ok 2 - missing serving size → unknown, never 0
  ---
  duration_ms: 0.217134
  type: 'test'
  ...
# Subtest: serving_quantity used when present (330 ml can ≈ 145 kcal)
ok 3 - serving_quantity used when present (330 ml can ≈ 145 kcal)
  ---
  duration_ms: 0.149878
  type: 'test'
  ...
# Subtest: not-found barcode normalizes to found:false
ok 4 - not-found barcode normalizes to found:false
  ---
  duration_ms: 0.53326
  type: 'test'
  ...
# Subtest: v3.6 nutrition: 75 g of 3017620422003 = 404.25 kcal (matches Rowan's independent check)
ok 5 - v3.6 nutrition: 75 g of 3017620422003 = 404.25 kcal (matches Rowan's independent check)
  ---
  duration_ms: 0.319678
  type: 'test'
  ...
# Subtest: v3.6 uses declared value (539), not value_computed (533.3)
ok 6 - v3.6 uses declared value (539), not value_computed (533.3)
  ---
  duration_ms: 0.16404
  type: 'test'
  ...
# Subtest: v3.6 estimates are excluded from totals by default (Q16)
ok 7 - v3.6 estimates are excluded from totals by default (Q16)
  ---
  duration_ms: 0.198564
  type: 'test'
  ...
# Subtest: kJ fallback when kcal missing
ok 8 - kJ fallback when kcal missing
  ---
  duration_ms: 0.07126
  type: 'test'
  ...
1..8
# tests 8
# suites 0
# pass 8
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50.613517
```

## Not run

| File | Why |
|---|---|
| `handoff.spec.ts.md` | The app doesn't exist yet; it runs once the app is built. |
| `device-checklist.md` | Needs real iPhone and Android devices. |
