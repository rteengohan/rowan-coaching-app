# Example results — agent-console-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/agent-console-engineer/examples && node approval-guard.mjs`: PASS (exit 0)

```
paths: [["src/today/AskRowanButton.tsx","ok"],["docs/decisions.md","ok"]]
approval valid for unchanged diff: true
approval valid after diff changed: false → re-approval required
risky proposal: [[".env.production","DENY"],["src/auth/session.ts","NEEDS HUMAN DEVELOPER"],["netlify.toml","NEEDS HUMAN DEVELOPER"],["scripts/x.sh","DENY (not in allowlist)"]]
```

## `cd knowledge/agent-console-engineer/examples && node proposal-schema.mjs`: PASS (exit 0)

```
good proposal: {"ok":true}
bad proposal:  {"ok":false,"errors":["missing tests","missing rollback","bad risk yolo","files[0].path unsafe","files[0].action invalid"]}
stop_reason=end_turn: validate JSON
stop_reason=refusal: do not store; show reason, allow retry
stop_reason=max_tokens: do not store; show reason, allow retry
```

## Not run

| File | Why |
|---|---|
| `github-sequence.md` | Would need a GitHub token and Rowan's approval; documented only. |
