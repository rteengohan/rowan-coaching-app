---
name: claude-code-agent-authoring
description: "Use when creating or editing project subagents or skills: Claude Code file formats, frontmatter fields, preloading skills and validation."
---

# Authoring Claude Code subagents and skills (retrieved 2026-12-10)

- **Subagents:** `.claude/agents/<id>.md` with YAML frontmatter between `---` markers on line 1.
  - Required: `name`, `description`.
  - Useful: `tools` (comma list, or omit to inherit), `model` (`opus`|`sonnet`|`haiku`|full ID|`inherit`), `skills` (preloaded in full at startup, first 32), `color`, `effort`, `maxTurns`.
  - Unknown fields are silently ignored, so spell them exactly (camelCase).
  - Files are skipped when there is no name, the name starts with `-` or contains `:`, there is no description, or the YAML is bad.
- **Skills:** `.claude/skills/<name>/SKILL.md`. The `description` is recommended (combined with `when_to_use` it is capped at 1,536 chars).
  - Don't set `disable-model-invocation: true` on a skill you want to preload into a subagent.
  - Supporting files can sit beside `SKILL.md`.
- **Nesting:** listing `Agent` in tools lets a subagent spawn others, up to the depth limit (3 by default).
- **Validate:** `claude plugin validate .claude/agents`, plus `node knowledge/agent-builder/examples/validate-agents.mjs` for our skill and knowledge cross-checks.
- Sources: https://code.claude.com/docs/en/sub-agents · https://code.claude.com/docs/en/skills
