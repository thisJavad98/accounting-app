export type OrgPlanId = "free" | "pro" | "max";

export type OrgPlan = {
  id: OrgPlanId;
  /** Maximum active groups and QR codes. `null` means unlimited. */
  groups: number | null;
  priceToman: number;
  /** Duration applied when the admin activates the plan without choosing days. `null` means permanent. */
  defaultDurationDays: number | null;
};

export const ORG_PLANS: Record<OrgPlanId, OrgPlan> = {
  free: { id: "free", groups: 10, priceToman: 0, defaultDurationDays: null },
  pro: { id: "pro", groups: 200, priceToman: 199_000, defaultDurationDays: 30 },
  max: { id: "max", groups: null, priceToman: 9_999_000, defaultDurationDays: null },
};

export const ORG_PAYMENT_CARD = "6219861895643178";
export const ORG_PAYMENT_TELEGRAM = "javad_mgf";

export function isOrgPlanId(value: unknown): value is OrgPlanId {
  return value === "free" || value === "pro" || value === "max";
}

export function effectiveOrgPlan(plan: OrgPlanId, expiresAt: Date | string | null | undefined, now = Date.now()): OrgPlanId {
  if (plan === "free") return "free";
  if (!expiresAt) return plan;
  const time = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(expiresAt);
  if (!Number.isFinite(time) || time <= now) return "free";
  return plan;
}

export function orgGroupLimit(plan: OrgPlanId): number | null {
  return ORG_PLANS[plan].groups;
}

export function isWithinOrgGroupLimit(plan: OrgPlanId, activeGroups: number) {
  const limit = orgGroupLimit(plan);
  return limit === null || activeGroups < limit;
}

/** Pro and Max plans can send private messages, discount codes and campaigns to their groups. */
export function canOrgMessage(plan: OrgPlanId) {
  return plan === "pro" || plan === "max";
}

/**
 * Computes the new expiry when an admin activates a plan.
 * `durationDays: null` means permanent. `undefined` uses the plan default.
 */
export function activationExpiry(
  plan: OrgPlanId,
  currentExpiresAt: Date | string | null | undefined,
  durationDays: number | null | undefined,
  now = new Date(),
): Date | null {
  if (plan === "free") return null;
  const days = durationDays === undefined ? ORG_PLANS[plan].defaultDurationDays : durationDays;
  if (days === null) return null;
  if (!Number.isInteger(days) || days <= 0 || days > 3650) throw new Error("invalid_duration");
  const current = currentExpiresAt ? new Date(currentExpiresAt) : null;
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}
