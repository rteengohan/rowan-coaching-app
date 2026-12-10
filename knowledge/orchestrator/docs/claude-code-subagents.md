# Claude Code subagents: what the orchestrator needs to know

Retrieved **2026-12-10** from https://code.claude.com/docs/en/sub-agents

- Project subagents live in `.claude/agents/`. Claude Code watches the folder, so edits apply to the next delegation without a restart.
- A subagent gets **its own system prompt** (the file body) plus basic environment details, not the main Claude Code system prompt. It starts **without the conversation history**, so every delegation prompt must carry the context it needs.
- `skills` in frontmatter preloads the full skill content at startup (first 32 names).
- **Parallel and background:** custom subagents started from the main conversation run in the background by default. At least 20 can run at once (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` changes this).
- **Nesting:** a subagent with `Agent` in `tools` can spawn subagents, up to 3 layers below the main conversation by default (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). Only the orchestrator has `Agent` in this project.
- **Model order:** the per-invocation model parameter, then the frontmatter `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model.
- **Isolation:** `isolation: worktree` gives a subagent an isolated repo copy. Use it when two parallel agents might touch the same files.
- Check which model a running subagent uses with `/tasks`.
