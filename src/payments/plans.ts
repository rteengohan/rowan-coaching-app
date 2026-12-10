/*
 * Plans config (D19). The ONE place prices live. Edit here only. Owner: Hollis.
 * Amounts are integer cents in USD. Both plans are prepaid, one calendar month at a time.
 * Recurring billing is a separate explicit opt-in (mode: subscription); the default is a
 * one-time monthly payment.
 */
export type PlanId = "individual" | "group";

export interface Plan {
  id: PlanId;
  name: string;
  /** Price per month, in cents. */
  monthlyCents: number;
  currency: "USD";
}

export const PLANS: Readonly<Record<PlanId, Plan>> = {
  individual: { id: "individual", name: "Individual coaching", monthlyCents: 22500, currency: "USD" },
  group: { id: "group", name: "Group coaching", monthlyCents: 10000, currency: "USD" },
};

export function isPlanId(value: unknown): value is PlanId {
  return value === "individual" || value === "group";
}

export function getPlan(id: string): Plan | null {
  return isPlanId(id) ? PLANS[id] : null;
}

export const INDIVIDUAL_MONTHLY_CENTS: number = PLANS.individual.monthlyCents;

/** Format integer cents as USD with Intl, e.g. 22500 -> "$225.00". */
export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
