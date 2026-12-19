import { monthDays, todayKey, type DayKey } from "./dates";
import { reportCurrency, summarizeTransactions, transactionCurrency } from "./finance";
import type { Budget } from "./v2-types";
import type { Currency, Locale, Transaction } from "./types";

export type BudgetProgress = {
  budget: Budget;
  spentMinor: bigint;
  remainingMinor: bigint;
  usedPercent: number;
  daysRemaining: number;
  exceeded: boolean;
  approaching: boolean;
  mixedCurrency: boolean;
};

function monthExpenseMinor(transactions: readonly Transaction[], days: readonly DayKey[], currency: Currency, category?: string) {
  const set = new Set(days);
  const scoped = transactions.filter((tx) => {
    if (tx.smsBalanceOnly || tx.kind !== "expense") return false;
    if (category && tx.category !== category) return false;
    const key = new Date(tx.at);
    const day = `${key.getFullYear()}-${String(key.getMonth() + 1).padStart(2, "0")}-${String(key.getDate()).padStart(2, "0")}`;
    return set.has(day);
  });
  const summaries = summarizeTransactions(scoped, currency);
  const match = summaries.find((item) => item.currency === reportCurrency(currency, currency) || item.currency === currency);
  const mixed = summaries.some((item) => item.currency !== (match?.currency ?? currency) && item.minor.expenses > BigInt(0));
  return { spent: match?.minor.expenses ?? BigInt(0), mixed, summaries };
}

export function daysRemainingInMonth(today: DayKey, locale: Locale): number {
  const days = monthDays(today, locale);
  const index = days.indexOf(today);
  return index < 0 ? 0 : days.length - index;
}

export function budgetProgress(
  budget: Budget,
  transactions: readonly Transaction[],
  locale: Locale,
  today: DayKey = todayKey(),
): BudgetProgress {
  const days = budget.period === "week"
    ? Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${budget.start}T12:00:00`);
      date.setDate(date.getDate() + index);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    })
    : monthDays(budget.start, locale);
  const { spent, mixed } = monthExpenseMinor(transactions, days, budget.currency, budget.category);
  const limit = BigInt(budget.amountMinor);
  const remaining = limit - spent;
  const usedPercent = limit > BigInt(0) ? Number((spent * BigInt(1000)) / limit) / 10 : spent > BigInt(0) ? 100 : 0;
  return {
    budget,
    spentMinor: spent,
    remainingMinor: remaining,
    usedPercent,
    daysRemaining: budget.period === "month" ? daysRemainingInMonth(today, locale) : Math.max(0, days.filter((day) => day >= today).length),
    exceeded: spent > limit,
    approaching: limit > BigInt(0) && usedPercent >= budget.alertThreshold && spent <= limit,
    mixedCurrency: mixed,
  };
}

export function currentMonthBudget(budgets: readonly Budget[], monthStart: string): Budget | undefined {
  return budgets.find((budget) => budget.period === "month" && !budget.category && budget.start === monthStart);
}

export function spendingPaceWarning(spentMinor: bigint, budgetMinor: bigint, elapsedDays: number, totalDays: number): boolean {
  if (budgetMinor <= BigInt(0) || elapsedDays <= 0 || totalDays <= 0) return false;
  const expected = (budgetMinor * BigInt(elapsedDays)) / BigInt(totalDays);
  return spentMinor > (expected * BigInt(13)) / BigInt(10);
}

export function compatibleBudgetCurrency(transactions: readonly Transaction[], preferred: Currency): boolean {
  return transactions.every((tx) => tx.smsBalanceOnly || tx.kind !== "expense" || reportCurrency(transactionCurrency(tx), preferred) === preferred || transactionCurrency(tx) === preferred);
}
