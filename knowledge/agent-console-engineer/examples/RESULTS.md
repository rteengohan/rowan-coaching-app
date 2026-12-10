# Example results — agent-console-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/agent-console-engineer/examples && node approval-guard.mjs`: PASS (exit 0)

```
1 client tries to approve      : blocked: not authorized
2 diff changed after approval  : blocked: diff changed after approval
3 Rowan approves once          : committed c8715fc to main → Netlify production deploy (no Deploy Preview)
4 double tap / network retry   : already applied: c8715fc (no second commit)
5 proposal made before p1      : blocked: stale (main moved), regenerate
6 risky paths                  : blocked: path .env.production (denied), src/auth/session.ts (human-developer-only)
7 approval p4 within the hour : committed c9f8324 to main → Netlify production deploy (no Deploy Preview)
7 approval p5 within the hour : committed c034a6e to main → Netlify production deploy (no Deploy Preview)
7 approval p6 within the hour : blocked: rate limit (approvals per hour)
commits on main: 3 (expected 3: p1, p4, p5; p6 rate-limited)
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
