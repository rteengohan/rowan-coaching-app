---
name: team-orchestration
description: "Use when planning or coordinating work across agents: parallel waves, hand-off contracts, peer-review pairs and stage gates for this project."
---

# Team orchestration

- **Plan as a dependency graph.** Tasks with no unmet dependencies run **in parallel**, one agent each, with disjoint files. Next waves start when their inputs land.
- **Hand-off contract** (every agent returns): what changed (files), how it was verified (commands plus results), status label, open risks, decisions needed from Rowan, and the next suggested owner.
- **Peer review:** every change gets one reviewer from a different specialty (see CLAUDE.md, "Peer review pairs"). Security reviews anything touching auth, RLS, payments, secrets or the Agents console. QA verifies before it is called done.
- **Stage gates:** do only the current guide step, stop at its boundary, and report.
- **Decisions with cost, privacy or client-service consequences go to Rowan.** Never decide them inside a wave.
