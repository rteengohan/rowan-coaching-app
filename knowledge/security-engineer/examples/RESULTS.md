# Example results — security-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `node knowledge/security-engineer/examples/secret-scan.mjs`: PASS (exit 0)

```
clean: 152 files scanned, no secrets or personal emails found
```

## Not run

| File | Why |
|---|---|
| `rls-negative-tests.sql` | Needs a local Supabase/Postgres; not available here. |
| `threat-model.md` | Prose table. |
