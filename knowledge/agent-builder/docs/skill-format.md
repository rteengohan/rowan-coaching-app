# Skill format

Retrieved **2026-12-10** from https://code.claude.com/docs/en/skills

- **Location:** `.claude/skills/<skill-name>/SKILL.md` (project scope, commit it to share).
- **Frontmatter:** all fields optional, `description` recommended. `name` defaults to the directory name. `description` plus `when_to_use` is truncated at 1,536 chars in the listing. Field names are lowercase-hyphenated (except `when_to_use`).
- `disable-model-invocation: true` **prevents preloading into subagents**, so never set it on our shared knowledge skills.
- `user-invocable: false` hides a skill from the `/` menu (for background knowledge).
- Supporting files (reference.md, scripts/) can sit beside SKILL.md. Reference them from SKILL.md.
- **In a normal session:** only descriptions load until the skill is invoked. **In a subagent's `skills:` list:** the full content loads at startup.
- If YAML doesn't parse, the skill still loads, with no fields set.
