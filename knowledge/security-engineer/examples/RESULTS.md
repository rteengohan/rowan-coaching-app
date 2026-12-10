# Example results — security-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `node knowledge/security-engineer/examples/secret-scan.mjs`: PASS (exit 0)

```
clean: 153 files scanned, no secrets or personal emails found
```

Step 11 re-run (2026-12-10, after adding a Supabase secret-key rule): PASS (exit 0)

```
clean: 178 files scanned, no secrets or personal emails found
```

## Not run

| File | Why |
|---|---|
| `rls-negative-tests.sql` | Pattern only. Step 11: the runnable version is `supabase/tests/` on a **local mock** (`bash supabase/tests/run-local-mock.sh`). Results are in `supabase/tests/RESULTS.md`. |
| `threat-model.md` | Prose table. |
