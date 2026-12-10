# Example results — agent-builder

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `node knowledge/agent-builder/examples/validate-agents.mjs`: PASS (exit 0)

```
agent-builder                      Tobin   sonnet  skills=5
agent-console-engineer             Arlo    opus    skills=7
coaching-product-specialist        Dalia   sonnet  skills=5
media-video-engineer               Juno    sonnet  skills=7
netlify-engineer                   Nell    sonnet  skills=5
open-food-facts-integrator         Basil   haiku   skills=7
orchestrator                       Maren   opus    skills=5
payments-engineer                  Hollis  sonnet  skills=7
pwa-mobile-engineer                Kai     sonnet  skills=7
qa-engineer                        Quinn   sonnet  skills=7
reminders-notifications-engineer   Tess    sonnet  skills=7
security-engineer                  Vera    opus    skills=8
software-architect                 Ines    opus    skills=8
ui-designer-apple-liquid-glass     Sable   sonnet  skills=6
ux-designer-apple-hig              Wren    sonnet  skills=6

OK: 15 agents, all skills, knowledge folders and agent-brains rows check out.
```

## Not run

| File | Why |
|---|---|
| `new-agent-walkthrough.md` | Procedure only; the Step 11 agent must not be created before Step 11. |
