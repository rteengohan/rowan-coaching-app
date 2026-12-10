import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const jsonPath = join(root, "src/generated/team.json");
const load = () => JSON.parse(readFileSync(jsonPath, "utf8"));

describe("generated team data", () => {
  it("has 21 agents with name, personality and an alias model", () => {
    const { agents } = load();
    expect(agents).toHaveLength(21);
    expect(agents).toContainEqual(expect.objectContaining({
      id: "business-risk-reviewer", name: "Arden", model: "sonnet",
      skills: expect.arrayContaining(["coaching-risk-review"]),
    }));
    expect(agents).toContainEqual(expect.objectContaining({
      id: "dream-agent", name: "Dream", model: "sonnet",
      skills: expect.arrayContaining(["coaching-experiments", "privacy-fictional-data"]),
    }));
    for (const a of agents) {
      expect(a.name, a.id).toBeTruthy();
      expect(a.personality, a.id).toBeTruthy();
      expect(["opus", "sonnet", "haiku"]).toContain(a.model);
    }
  });

  it("every skill exists as .claude/skills/<name>/SKILL.md", () => {
    for (const a of load().agents)
      for (const s of a.skills) expect(existsSync(join(root, ".claude/skills", s, "SKILL.md")), `${a.id}:${s}`).toBe(true);
  });

  it("contains no '@' except in '@example.com'", () => {
    const text = readFileSync(jsonPath, "utf8").replaceAll("@example.com", "");
    expect(text).not.toContain("@");
  });

  it("regenerating yields identical JSON", () => {
    const before = readFileSync(jsonPath, "utf8");
    execFileSync("node", ["scripts/gen-team.mjs"], { cwd: root });
    expect(readFileSync(jsonPath, "utf8")).toBe(before);
  });
});
