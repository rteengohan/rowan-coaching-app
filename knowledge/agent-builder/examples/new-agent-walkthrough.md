# Worked example: adding an agent (dry run, not executed)

**Scenario:** Step 11 asks for the Supabase authentication specialist. This shows the procedure only. The real agent is **not** created before Step 11.

1. Re-read `docs/subagent-format.md` and check that the official page hasn't changed (note the date).
2. Pick an ID that fits the roster style, for example `supabase-auth-specialist` (lowercase, hyphens, no `:`).
3. Draft the frontmatter:
   ```yaml
   ---
   name: supabase-auth-specialist
   description: "<First name> — Owns Supabase Auth sign-in, roles and session handling. Use for auth work."
   tools: Read, Write, Edit, Glob, Grep, Bash, WebFetch, WebSearch
   model: sonnet
   skills:
     - knowledge-first
     - privacy-fictional-data
     - supabase-rls-storage
     - secrets-handling
   ---
   ```
4. Body: who you are, **Before you answer** (pointing at `knowledge/supabase-auth-specialist/`), responsibilities, never-list, hand-off contract.
5. Create `knowledge/supabase-auth-specialist/{README.md,docs/,examples/}` with dated official references and 2–3 examples.
6. Add a row to `docs/agent-brains.md` and the roster.
7. Run `node knowledge/agent-builder/examples/validate-agents.mjs` and `claude plugin validate .claude/agents`. Both must pass.
