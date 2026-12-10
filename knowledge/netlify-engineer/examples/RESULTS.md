# Example results — netlify-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/netlify-engineer/examples && node route-by-limits.mjs`: PASS (exit 0)

```
OFF barcode lookup: synchronous function OK
60 s form video upload: too big for a function (45 MB > 6 MB) → direct signed upload to Supabase Storage
Claude change proposal: > 60 s → background function, UI polls status
reminder dispatch (500 due): scheduled limit is 30 s → scheduled fn enqueues, background fn processes
Stripe webhook: synchronous function OK
```

## Not run

| File | Why |
|---|---|
| `netlify.toml.example` | No Netlify project for this repo yet; not deployed. |
| `env-plan.md` | Names only; Rowan enters values. |
