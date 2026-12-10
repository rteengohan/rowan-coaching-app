# Example results — payments-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/payments-engineer/examples && node webhook-signature.mjs`: PASS (exit 0)

```
valid header:      ok
tampered body:     reject: bad signature
replayed (1h old): reject: timestamp outside tolerance
```

## `cd knowledge/payments-engineer/examples && node unused-month-estimate.mjs`: PASS (exit 0)

```
4-call month, 3 delivered                {"amount":56.25,"basis":"225 × 1/4","review":"clear","flags":[]}
5-call month, 3 delivered                {"amount":90,"basis":"225 × 2/5","review":"clear","flags":[]}
4-call month, 2 delivered, 1 no-show     {"amount":56.25,"basis":"225 × 1/4","review":"AMBIGUOUS — needs Rowan's review","flags":["1 client no-show(s): rule not decided (open question Q7)"]}
group 4-call month, 4 delivered          {"amount":0,"basis":"100 × 0/4","review":"clear","flags":[]}
```

## `cd knowledge/payments-engineer/examples && node webhook-dedupe.mjs`: PASS (exit 0)

```
evt_demo_1 → marked paid
evt_demo_1 → duplicate ignored
evt_demo_2 → session expired: month stays due
ledger: [{"month":"2026-12","state":"paid"}] (expected exactly one paid entry)
```
