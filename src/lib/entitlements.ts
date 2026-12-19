export type PlusFeature =
  | "categoryBudgets"
  | "weeklyBudget"
  | "multipleGoals"
  | "categoryRules"
  | "advancedInsights"
  | "recurring"
  | "installments"
  | "debts"
  | "advancedPortfolio"
  | "advancedReports"
  | "plusWrapped"
  | "financialPlanning"
  | "cheques"
  | "cashflowForecast"
  | "smartInsights"
  | "availableToSpend"
  | "purchaseSimulator";

export type FreeFeature =
  | "transactions"
  | "smsImport"
  | "categorySuggestions"
  | "search"
  | "reports"
  | "monthlyBudget"
  | "savingGoal"
  | "assets"
  | "backup"
  | "csvExport"
  | "offline";

export const PLUS_FEATURES: readonly PlusFeature[] = [
  "categoryBudgets",
  "weeklyBudget",
  "multipleGoals",
  "categoryRules",
  "advancedInsights",
  "recurring",
  "installments",
  "debts",
  "advancedPortfolio",
  "advancedReports",
  "plusWrapped",
  "financialPlanning",
  "cheques",
  "cashflowForecast",
  "smartInsights",
  "availableToSpend",
  "purchaseSimulator",
];

export const FREE_FEATURES: readonly FreeFeature[] = [
  "transactions",
  "smsImport",
  "categorySuggestions",
  "search",
  "reports",
  "monthlyBudget",
  "savingGoal",
  "assets",
  "backup",
  "csvExport",
  "offline",
];

export type EntitlementStatus =
  | "free"
  | "plus-active"
  | "payment-pending"
  | "plus-expired"
  | "verification-unavailable";

export type Entitlement = {
  status: EntitlementStatus;
  plan?: "monthly" | "yearly";
  expiresAt?: number;
  verifiedAt?: number;
  subscriptionId?: string;
};

export const FREE_ENTITLEMENT: Entitlement = { status: "free" };

export function isPlusActive(entitlement: Entitlement, now = Date.now()): boolean {
  if (entitlement.status !== "plus-active") return false;
  if (entitlement.expiresAt !== undefined && entitlement.expiresAt <= now) return false;
  return true;
}

export function canUsePlusFeature(feature: PlusFeature, entitlement: Entitlement, now = Date.now()): boolean {
  void feature;
  return isPlusActive(entitlement, now);
}

export function canCreateSavingGoal(activeCount: number, entitlement: Entitlement, now = Date.now()): boolean {
  if (isPlusActive(entitlement, now)) return true;
  return activeCount < 1;
}

export function canCreateBudget(
  existing: { period: "month" | "week"; category?: string }[],
  next: { period: "month" | "week"; category?: string },
  entitlement: Entitlement,
  now = Date.now(),
): boolean {
  if (isPlusActive(entitlement, now)) return true;
  if (next.period === "week" || next.category) return false;
  return !existing.some((budget) => budget.period === "month" && !budget.category);
}

export function resolveEntitlement(entitlement: Entitlement, now = Date.now()): Entitlement {
  if (entitlement.status === "plus-active" && entitlement.expiresAt !== undefined && entitlement.expiresAt <= now) {
    return { ...entitlement, status: "plus-expired" };
  }
  return entitlement;
}
