# Example results — orchestrator

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/orchestrator/examples && node plan-waves.mjs`: PASS (exit 0)

```
Wave 1 [parallel]: flows (ux-designer-apple-hig), tokens (ui-designer-apple-liquid-glass), schema (software-architect), seed-week (coaching-product-specialist)
Wave 2 [parallel]: rls-tests (security-engineer), outbox (pwa-mobile-engineer)
Wave 3 [parallel]: capture-ui (media-video-engineer)
Wave 4 [parallel]: e2e-handoff (qa-engineer)
review flows: ui-designer-apple-liquid-glass
review tokens: ux-designer-apple-hig
review schema: security-engineer
review seed-week: ux-designer-apple-hig
review rls-tests: software-architect
review outbox: qa-engineer
review capture-ui: pwa-mobile-engineer
review e2e-handoff: orchestrator
```

## Not run

| File | Why |
|---|---|
| `delegation-prompt.md` | Prose example of a delegation prompt; nothing to execute. |
| `stage-report.md` | Fictional report template; nothing to execute. |
