import { addDays, dayKey, monthDays, todayKey, weekDays, type DayKey } from "./dates";
import { categoryAllocations } from "./splits";
import { isIranianCurrency, minorToMoney, moneyToMinor, reportCurrency, transactionCurrency } from "./finance";
import type { Budget, Currency, Locale, Transaction } from "./types";

const zero = BigInt(0);

export const DEFAULT_BUDGET_THRESHOLDS = [50, 80, 100];

export type BudgetProgress = {
  budget: Budget;
  spentMinor: bigint;
  remainingMinor: bigint;
  spent: number;
  remaining: number;
  ratio: number;
  daysRemaining: number;
  dailyAllowance: number;
  state: "ok" | "watch" | "limit" | "over";
  periodStart: DayKey;
  periodEnd: DayKey;
};

export function budgetPeriod(budget: Budget, locale: Locale, today = todayKey()): { start: DayKey; end: DayKey } {
  if (budget.period === "weekly") {
    const days = weekDays(today, locale);
    return { start: days[0], end: days[6] };
  }
  const days = monthDays(today, locale);
  return { start: days[0], end: days[days.length - 1] };
}

function inPeriod(tx: Transaction, start: DayKey, end: DayKey): boolean {
  const day = dayKey(new Date(tx.at));
  return day >= start && day <= end;
}

function compatible(tx: Transaction, budget: Budget): boolean {
  const currency = transactionCurrency(tx);
  return currency === budget.currency || (isIranianCurrency(currency) && isIranianCurrency(budget.currency));
}

export function budgetSpend(budget: Budget, transactions: readonly Transaction[], locale: Locale, today = todayKey()): bigint {
  const { start, end } = budgetPeriod(budget, locale, today);
  let spent = zero;
  for (const tx of transactions) {
    if (tx.kind !== "expense" || tx.smsBalanceOnly) continue;
    if (!inPeriod(tx, start, end) || !compatible(tx, budget)) continue;
    if (budget.accountId && tx.accountId !== budget.accountId) continue;
    const allocations = categoryAllocations(tx);
    for (const row of allocations) {
      if (budget.category && row.category !== budget.category) continue;
      const currency = transactionCurrency(tx);
      let minor = row.minor;
      if (currency !== budget.currency) {
        if (currency === "IRR" && budget.currency === "IRT") minor /= BigInt(10);
        else if (currency === "IRT" && budget.currency === "IRR") minor *= BigInt(10);
        else continue;
      }
      spent += minor;
    }
  }
  return spent;
}

export function budgetProgress(
  budget: Budget,
  transactions: readonly Transaction[],
  locale: Locale,
  displayCurrency?: Currency,
  today = todayKey(),
): BudgetProgress {
  const { start, end } = budgetPeriod(budget, locale, today);
  const spentMinor = budgetSpend(budget, transactions, locale, today);
  const amountMinor = BigInt(budget.amountMinor ?? moneyToMinor(budget.amount, budget.currency) ?? 0);
  const remainingMinor = amountMinor - spentMinor;
  const ratio = amountMinor === zero ? 0 : Number(spentMinor) / Number(amountMinor);
  const daysRemaining = Math.max(0, Math.round((fromDay(end) - fromDay(today < start ? start : today)) / 86_400_000) + (today <= end ? 1 : 0));
  const dailyAllowance = daysRemaining > 0 ? minorToMoney(remainingMinor > zero ? remainingMinor / BigInt(daysRemaining) : zero, budget.currency) : 0;
  const state = ratio > 1 ? "over" : ratio >= 1 ? "limit" : ratio >= 0.8 ? "watch" : "ok";
  const currency = reportCurrency(budget.currency, displayCurrency);
  return {
    budget,
    spentMinor,
    remainingMinor,
    spent: minorToMoney(convert(spentMinor, budget.currency, currency), currency),
    remaining: minorToMoney(convert(remainingMinor, budget.currency, currency), currency),
    ratio,
    daysRemaining,
    dailyAllowance,
    state,
    periodStart: start,
    periodEnd: end,
  };
}

export function budgetHistory(
  budget: Budget,
  transactions: readonly Transaction[],
  locale: Locale,
  displayCurrency?: Currency,
  periods = 3,
  today = todayKey(),
): BudgetProgress[] {
  const rows: BudgetProgress[] = [];
  let cursor = today;
  for (let i = 0; i < periods; i++) {
    const progress = budgetProgress(budget, transactions, locale, displayCurrency, cursor);
    rows.push(progress);
    cursor = addDays(progress.periodStart, -1);
  }
  return rows;
}

function fromDay(key: DayKey): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

function convert(minor: bigint, from: Currency, to: Currency): bigint {
  if (from === to) return minor;
  if (from === "IRR" && to === "IRT") return minor / BigInt(10);
  if (from === "IRT" && to === "IRR") return minor * BigInt(10);
  return minor;
}

export function crossedThresholds(progress: BudgetProgress, seen: readonly string[]): { key: string; threshold: number }[] {
  const hits: { key: string; threshold: number }[] = [];
  const thresholds = [...progress.budget.thresholds, 101].sort((a, b) => a - b);
  for (const threshold of thresholds) {
    const reached = threshold === 101 ? progress.ratio > 1 : progress.ratio * 100 >= threshold;
    const key = `${progress.budget.id}:${progress.periodStart}:${threshold}`;
    if (reached && !seen.includes(key)) hits.push({ key, threshold });
  }
  return hits;
}

export function remainingDaysInPeriod(end: DayKey, today = todayKey()): number {
  if (today > end) return 0;
  let days = 0;
  for (let day = today; day <= end; day = addDays(day, 1)) days++;
  return days;
}
