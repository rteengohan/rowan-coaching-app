import { describe, expect, it } from "vitest";
import { formatLoad } from "../../src/domain/coaching.ts";
import { poundLoad } from "../../src/domain/pounds.ts";

describe("training loads", () => {
  it("converts a legacy set once, preserving metadata and the stored value", () => {
    const saved = { id: "one", unit: "kg" as const, load: 12 };
    const edited = poundLoad(saved);
    expect(edited).toEqual({ id: "one", unit: "lb", load: 26.5 });
    expect(poundLoad(edited)).toEqual(edited);
    expect(saved.load).toBe(12);
    expect(formatLoad(saved.load, saved.unit)).toBe("26.5 lb");
    expect(formatLoad(45.25, "lb")).toBe("45.25 lb");
  });
  it("keeps optional loads and bodyweight distinct", () => {
    expect(poundLoad({ unit: "kg", load: null })).toEqual({ unit: "lb", load: null });
    expect(formatLoad(null, "kg")).toBe("your choice of load");
    expect(formatLoad(null, "bodyweight")).toBe("bodyweight");
  });
});
