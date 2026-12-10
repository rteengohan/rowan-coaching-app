# Example results — software-architect

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/software-architect/examples && node agenda-rollup.mjs`: PASS (exit 0)

```
{
  "items": [
    "a1: Knee caves on squat? [queued_for_call]",
    "a4: Rest time between sets [answered]"
  ],
  "carriedActions": [
    "x1: Film side-view squat"
  ]
}
assertions passed
```

## Not run

| File | Why |
|---|---|
| `items-schema.sql` | Needs Postgres/Supabase, which isn't available in this environment. |
| `adr-example.md` | Prose ADR. |
