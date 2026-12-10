# Worked example: a self-contained delegation prompt (not executable)

Subagents start without the conversation history, so every prompt carries its own context.

> **To:** `open-food-facts-integrator` (Basil)
> **Task:** Implement the pure normalizer `normalizeOffV3(json)` and `kcalFor(entry)` in `src/food/`, with unit tests.
> **Inputs:** `knowledge/open-food-facts-integrator/examples/fixtures/*.json`, `docs/open-food-facts.md`, skill `food-serving-math`.
> **Done when:** unknown nutrients are null (never 0), the not-found fixture yields `{found:false}`, and tests pass with `npm test`.
> **Files you own:** `src/food/**`. Don't edit other folders.
> **Return:** the hand-off contract. Reviewer: `qa-engineer`.
> **Out of scope:** network calls, UI, any decision about caching vendors (that goes to Rowan via me).
