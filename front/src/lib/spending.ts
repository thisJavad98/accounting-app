import { dayKey, monthDays } from "./dates";
import { convertMinor, transactionCurrency, transactionMinor } from "./finance";
import { transactionsInDays } from "./monthly-finance";
import type { SpendingPlan, Transaction } from "./types";

export const thresholds = {
  gentle: [80, 95],
  steady: [60, 85],
  strict: [40, 70],
} as const;

export function countsTowardPlan(tx: Transaction) {
  return tx.kind === "expense" && !tx.smsBalanceOnly && !tx.excludeFromSpendingPlan;
}

export function spendingStatus(plan: SpendingPlan, transactions: readonly Transaction[], today: string, rate?: number | null) {
  const days = monthDays(today, plan.calendar);
  const start = plan.start > days[0] ? plan.start : days[0];
  const end = days[days.length - 1];
  let spent = BigInt(0);
  let skipped = 0;
  for (const tx of transactionsInDays(transactions, start, end)) {
    if (!countsTowardPlan(tx)) continue;
    const amount = convertMinor(transactionMinor(tx), transactionCurrency(tx), plan.currency, rate);
    if (amount === null) skipped++;
    else spent += amount;
  }
  const limit = BigInt(plan.limitMinor);
  const remaining = limit - spent;
  const percent = Number(spent * BigInt(100) / limit);
  const [watch, warn] = thresholds[plan.level];
  const mood = spent > limit ? "over" : spent === limit ? "limit" :
    percent >= warn ? "warn" : percent >= watch ? "watch" : "good";
  return { start, end, spent, remaining, percent, mood, skipped } as const;
}

export function expenseLine(plan: SpendingPlan, tx: Transaction, status: ReturnType<typeof spendingStatus>, rate?: number | null) {
  if (!plan.enabled || !plan.assistant || !countsTowardPlan(tx)) return null;
  const date = dayKey(new Date(tx.at));
  if (date < status.start || date > status.end ||
      convertMinor(transactionMinor(tx), transactionCurrency(tx), plan.currency, rate) === null) return "logged";
  return status.mood;
}
