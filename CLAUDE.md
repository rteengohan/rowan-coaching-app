# Just Keep Rowan Fitness (repo rowan-coaching-app): notes for every agent session

> **Development branch first (2026-12-11):** read [`docs/developer-roadmap.md`](docs/developer-roadmap.md) before any work. It holds the owner's product direction, what exists versus local simulation versus planned, the sequenced roadmap and owners, and it **supersedes the older "push to `main`" and release steps below** for work on `claude/wizardly-tesla-8l1sbm`. No `main`, PR, deploy or live account changes unless Rowan explicitly asks in that session.

- **Repo:** `rteengohan/rowan-coaching-app`, branch `main`. The repo is **public**. It needs its own Netlify project (not created yet). The owner's earlier consulting-team project and other class apps are separate: don't touch them.
- **Course:** ISM 6427C. The work follows Dr. Lee's 16-step guide, which Rowan supplies in stages. Do only the current stage, then stop.
- **Current stage:** Step 12 (build and test the installable PWA) done on 2026-12-10, **stopped before provisioning, live deploy and the live Step 15 edit**. Results: `tests/RESULTS.md`; contributors: `docs/step-12-contributions.md`; decisions: `docs/open-questions.md` Q24–Q30. The public demo runs signed out; everything needing an account is labelled and fails closed.
- **Agents console, required class flow** (the only flow; see `docs/agents-console-approval.md`):
  1. Rowan signs in as the **single super admin**, sees the proposed diff, and **approves once**.
  2. A server function rechecks authorization, allowed paths, the expected file version and rate limits.
  3. It commits **directly to `main`**, and Netlify runs a **production deploy**.
  4. **Netlify Deploy Previews are turned off** for the class deployment.
  - There is no PR step and no second approval. Security checks and tests stay (the server rechecks, and tests run in the production build).
- **Read first:** `docs/README.md` → `docs/product-spec.md` → `docs/coaching-workflow.md` → `docs/decisions.md` → `docs/open-questions.md` → `docs/agent-brains.md`.
- **Supabase keys (professor's constraint, D23):** only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` plus the user's own access token. **No service-role, secret or admin key** anywhere (Netlify, runtime, client, tests, examples). Server functions forward the user's JWT so RLS applies. Super-admin promotion is owner-only manual SQL (`supabase/manual/promote-super-admin.sql`). See `docs/login-plan.md`.
- **Access rule (D25):** an unshared draft is private even from the coach. Only a deliberately shared item is visible, and only to the assigned coach. The super-admin flag alone grants no client data.
- **Privacy:** the raw product brief is private and must never be committed. Use fictional records only (reserved domains such as `example.com`). Keep client data, messages, payments, media and credentials out of code, docs, logs, screenshots and agent context. Rowan enters secrets in provider settings.
- **Priority:** the weekly handoff (capture → coach review → next-call agenda → follow-up) must work end to end in a 90-second demo before anything else.
- **Honesty:** label every capability Live / Sandbox/Test / Needs account / Needs device test / Needs owner approval.
- **Rowan decides** anything with cost, privacy or client-service consequences. Agents list the options and stop.

## The agent team

21 project subagents live in `.claude/agents/` (IDs from `docs/expert-roster.md`, names and models in `docs/agent-brains.md`). 26 shared skills live in `.claude/skills/` and are preloaded through each agent's `skills` field.

Ask **Dream** (`dream-agent`) to find one moment in a client's week where a small change could improve coaching. For a requested build, Dream can implement and test a reversible local change. Keep ideas separate from deployed features. No spending, publishing or client outreach.

Ask **Arden** (`business-risk-reviewer`) to spot legal risks and help prevent disputes before changing client promises, purchase or cancellation terms, health claims, consent or media sharing. Arden reviews fictional scenarios and public materials only. Arden is an AI reviewer without a law license and cannot give legal signoff, change an agreement, contact anyone or resolve a complaint on Rowan’s behalf.

Every agent has `knowledge/<agent-id>/` containing `docs/` (dated official references) and `examples/` (worked examples, with `RESULTS.md` recording what was run). Each agent's **Before you answer** section makes it read that folder first.

To talk to one agent directly, ask for it by ID or first name, for example "Use the security-engineer agent: Vera, what worries you about the Agents console?"

## How Maren (orchestrator) runs the work

### 1. Plan the step as a task graph
- Break the current guide step into tasks, each with **one owner**, its **inputs**, the **files it may touch**, and a **done-when** check taken from the acceptance criteria.
- Mark the dependencies between tasks. The worked example is `knowledge/orchestrator/examples/plan-waves.mjs`.

### 2. Assign independent work in parallel
- Every task whose dependencies are met starts **in the same wave, in parallel**, one subagent each.
- Parallel tasks must own **disjoint files**. If two might touch the same file, sequence them, or give one `isolation: worktree`.
- Each delegation prompt is **self-contained**, because subagents don't see this conversation. It states the goal, inputs, owned files, done-when check, the reviewer, and what is out of scope (see `knowledge/orchestrator/examples/delegation-prompt.md`).
- Typical first wave: Wren (flows), Sable (tokens), Ines (schema), Dalia (seed week and stories). Then Odile (auth, RLS, storage ownership), Vera (RLS tests), Kai (outbox), Basil (food), Hollis (payments) and Tess (reminders). Then Juno (capture UI), Arlo (Agents console, class flow) and Nell (production-only deploys, Deploy Previews off). Quinn (QA) closes each wave. For appearance and wording work, Mira (visual direction, benchmark) goes first, then Jules (copy). Ellis reviews cost and return before any feature with a running cost.

### 3. Route the hand-offs
Every agent ends with the **hand-off contract**:
1. **Changed:** files and a one-line purpose each
2. **Verified:** commands run and their actual results
3. **Status label**
4. **Risks**
5. **Decisions for Rowan**
6. **Suggested next owner and reviewer**

Maren checks the contract and forwards the outputs as inputs to the dependent tasks. Decisions for Rowan are collected into `docs/open-questions.md`, never decided inside a wave.

### 4. Organize peer review
Every change gets a reviewer **from a different specialty** before QA. Mandatory pairs:

| Author | Reviewer | Extra mandatory review |
|---|---|---|
| software-architect (Ines) | security-engineer (Vera) | none |
| security-engineer (Vera) | software-architect (Ines) | none |
| payments-engineer (Hollis) | software-architect (Ines) | **Vera**: every payment change |
| agent-console-engineer (Arlo) | software-architect (Ines) | **Vera**: every change |
| open-food-facts-integrator (Basil) | qa-engineer (Quinn) | none |
| pwa-mobile-engineer (Kai) | media-video-engineer (Juno) | none |
| media-video-engineer (Juno) | pwa-mobile-engineer (Kai) | Vera, if storage policies change |
| reminders-notifications-engineer (Tess) | coaching-product-specialist (Dalia) | none |
| ui-designer-apple-liquid-glass (Sable) | ux-designer-apple-hig (Wren) | none |
| ux-designer-apple-hig (Wren) | ui-designer-apple-liquid-glass (Sable) | none |
| coaching-product-specialist (Dalia) | ux-designer-apple-hig (Wren) | none |
| netlify-engineer (Nell) | security-engineer (Vera) | none |
| agent-builder (Tobin) | orchestrator (Maren) | none |
| supabase-auth-engineer (Odile) | security-engineer (Vera) | **Ines**: schema or migration changes |
| fitness-product-designer (Mira) | ui-designer-apple-liquid-glass (Sable) | Wren, if navigation or tap paths change |
| fitness-ux-writer (Jules) | ux-designer-apple-hig (Wren) | Dalia, if scope or check-in wording is involved |
| coaching-finance-analyst (Ellis) | payments-engineer (Hollis) | Rowan decides every price, plan or paid tier |
| dream-agent (Dream) | coaching-product-specialist (Dalia) | Wren reviews the interaction. Vera reviews privacy changes. Ellis reviews new costs. |
| business-risk-reviewer (Arden) | orchestrator (Maren) | Hollis checks payment records, Vera and Juno check privacy and media, Wren checks accessibility and Dalia checks coaching scope. Refer legal judgments to qualified counsel and coverage questions to the insurer through Rowan. |

- A reviewer reports findings as **blocking** or **non-blocking**. The author fixes blocking findings, and the reviewer re-checks.
- Nobody approves their own work. Quinn (QA) runs the tests last and reports exact results.

### 5. Close the step
Maren writes the step report (files, verification, status labels, decisions for Rowan), pushes to `main`, verifies the files on GitHub, and **stops at the stage boundary**.

- **Peer review means reviewing the work, not a GitHub PR.** Team work during development is committed to `main` after review and tests.
- Agents never change provider settings, spend money, create accounts or perform the live Agents-console change unless Rowan explicitly asks in that step.
- **Commit messages:** don't add session-link trailers to new public commits. Never rewrite existing history.

## Maintaining the team
- Tobin (`agent-builder`) owns `.claude/agents`, `.claude/skills` and `knowledge/`.
- After any change, run `node knowledge/agent-builder/examples/validate-agents.mjs` and `claude plugin validate .claude/agents`.
- The Supabase authentication specialist, Odile (`supabase-auth-engineer`), was added in **Step 11** (2026-12-10).
