import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_CLIENT_ID, createInitialState, seedWeek } from "../../src/demo/seed.ts";

function readJson(rel: string): any {
  return JSON.parse(readFileSync(resolve(process.cwd(), rel), "utf8"));
}

const content = readJson("content/checkin-questions.json");
const schema = readJson("content/checkin-questions.schema.json");

/** Tiny check of the schema's key rules (no validator dependency). Returns a list of problems. */
function validate(doc: any, s: any): string[] {
  const errs: string[] = [];
  const qs = s.properties.questions;
  const qi = qs.items;
  const allowedTop = Object.keys(s.properties);
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) return ["root must be an object"];
  for (const k of Object.keys(doc)) if (!allowedTop.includes(k)) errs.push(`unknown top-level key ${k}`);
  for (const k of s.required) if (!(k in doc)) errs.push(`missing ${k}`);
  if (doc.version !== s.properties.version.const) errs.push("version mismatch");
  if (!Array.isArray(doc.questions)) return [...errs, "questions must be an array"];
  if (doc.questions.length < qs.minItems) errs.push("too few questions");
  if (doc.questions.length > qs.maxItems) errs.push("too many questions");
  const seen = new Set<string>();
  const re = new RegExp(qi.properties.id.pattern);
  for (const q of doc.questions) {
    for (const k of Object.keys(q)) if (!(k in qi.properties)) errs.push(`unknown question key ${k}`);
    for (const k of qi.required) if (!(k in q)) errs.push(`question missing ${k}`);
    if (typeof q.id !== "string" || !re.test(q.id)) errs.push(`bad id ${String(q.id)}`);
    if (seen.has(q.id)) errs.push(`duplicate id ${q.id}`);
    seen.add(q.id);
    const p = qi.properties;
    if (typeof q.prompt !== "string" || q.prompt.length < p.prompt.minLength || q.prompt.length > p.prompt.maxLength)
      errs.push(`bad prompt for ${q.id}`);
    if ("hint" in q && (typeof q.hint !== "string" || q.hint.length > p.hint.maxLength)) errs.push(`bad hint for ${q.id}`);
    if (!Number.isInteger(q.maxLength) || q.maxLength < p.maxLength.minimum || q.maxLength > p.maxLength.maximum)
      errs.push(`bad maxLength for ${q.id}`);
  }
  return errs;
}

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => strings(v, out));
  return out;
}

describe("check-in questions content", () => {
  it("starts with the original three questions (win, obstacle, next); later additive questions are allowed", () => {
    const ids = content.questions.map((q: { id: string }) => q.id);
    expect(ids.slice(0, 3)).toEqual(["win", "obstacle", "next"]);
    expect(ids.length).toBeLessThanOrEqual(6); // the schema's maxItems
  });

  it("validates against the schema", () => {
    expect(validate(content, schema)).toEqual([]);
  });

  it("the schema check rejects bad edits", () => {
    const bad = (mutate: (d: any) => void) => {
      const d = structuredClone(content);
      mutate(d);
      return validate(d, schema).length;
    };
    expect(bad((d) => (d.questions = []))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions = Array(7).fill(d.questions[0])))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[0].id = "Win Now"))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[1].id = "win"))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[0].prompt = ""))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[0].prompt = "x".repeat(201)))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[0].maxLength = 1001))).toBeGreaterThan(0);
    expect(bad((d) => (d.questions[0].extra = true))).toBeGreaterThan(0);
    expect(bad((d) => (d.extra = true))).toBeGreaterThan(0);
  });

  it("the schema forbids extra properties everywhere", () => {
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.questions.items.additionalProperties).toBe(false);
  });
});

describe("demo seed", () => {
  it("starts fresh: client role, nothing shared, no open follow-ups", () => {
    const s = createInitialState();
    expect(s.role).toBe("client");
    expect(s.version).toBe(1);
    expect(s.items.filter((i) => i.status === "shared")).toEqual([]);
    expect(s.items).toEqual([]);
    expect(s.followUps.filter((f) => f.status === "open")).toEqual([]);
  });

  it("is the fictional client with a 4-6 exercise workout and a future call", () => {
    expect(seedWeek.client.id).toBe(DEMO_CLIENT_ID);
    expect(seedWeek.client.name).toBe("Juniper Vale");
    expect(seedWeek.coach.name).toBe("Coach Rowan");
    expect(seedWeek.workout.exercises.length).toBeGreaterThanOrEqual(4);
    expect(seedWeek.workout.exercises.length).toBeLessThanOrEqual(6);
    expect(seedWeek.goals.length).toBeGreaterThanOrEqual(2);
    expect(seedWeek.goals.length).toBeLessThanOrEqual(3);
    expect(Date.parse(seedWeek.nextCall.startUtc)).toBeGreaterThan(Date.now());
    expect(seedWeek.nextCall.tz).toBe(seedWeek.client.tz);
  });

  it("contains no '@' except '@example.com'", () => {
    const all = [...strings(seedWeek), ...strings(createInitialState())];
    for (const s of all) {
      expect(s.replace(/@example\.com/g, "")).not.toContain("@");
    }
  });
});
