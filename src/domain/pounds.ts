import type { LoadUnit } from "./types.ts";

// Old on-device records retain their original units until deliberately edited.
// One international pound equals exactly 0.45359237 kilograms.
export function pounds(value: number, unit: "kg" | "lb"): number {
  return unit === "kg" ? Math.round((value / 0.45359237) * 10) / 10 : value;
}

export function poundLoad<T extends { load: number | null; unit: LoadUnit }>(entry: T) {
  if (entry.unit !== "kg") return entry;
  return { ...entry, load: entry.load === null ? null : pounds(entry.load, "kg"), unit: "lb" as const };
}
