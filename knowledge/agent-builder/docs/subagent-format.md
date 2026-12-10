# Subagent file format

Retrieved **2026-12-10** from https://code.claude.com/docs/en/sub-agents (sections "Write subagent files", "Frontmatter reference", "Choose a model", "Preload skills into subagents")

- **Location:** `.claude/agents/<file>.md` (project scope, priority 3). The filename doesn't have to match `name`, but we keep them equal.
- **Frontmatter on line 1**, between `---` markers. **Required:** `name`, `description`.
- **Fields we use:**
  - `tools`: a comma list. Omit it to inherit everything. If no entry resolves, the agent fails to launch.
  - `model`: `opus`|`sonnet`|`haiku`|`fable`|full ID|`inherit`.
  - `skills`: a YAML list, preloaded in full, first 32.
  - `color`: red/blue/green/yellow/purple/orange/pink/cyan.
- Field names are camelCase and must match exactly. **Unknown fields are silently ignored.** `claude --debug` logs "does not recognize or apply".
- **Skipped files:** no `name`, the opening `---` not on the first line, a name starting with `-` or containing `:` or longer than 256 chars, a name without a description, or unparseable YAML.
- **Validate:** `claude plugin validate .claude/agents` (finds YAML that doesn't parse).
- To preload skills, use `skills:`. Don't list `Skill` in `tools`.
- Only the main-thread agent honours `Agent(type1, type2)` allowlists. In a subagent, `Agent` just enables nesting.
