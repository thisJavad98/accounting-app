import { dayKey, monthDays, shiftMonth, todayKey, type DayKey } from "./dates";
import { summarizeTransactions } from "./finance";
import { budgetProgress } from "./budgets";
import { goalAllocatedMinor } from "./goals";
import type { UpcomingObligation } from "./commitments";
import type { FundingSnapshot } from "./funding";
import type { Budget, GoalEvent, SavingGoal } from "./v2-types";
import type { Currency, Locale, Transaction } from "./types";

export type SpendingForecast = {
  recordedMinor: bigint;
  committedMinor: bigint;
  estimatedMinor: bigint;
  projectedMinor: bigint;
  remainingDays: number;
  limitedHistory: boolean;
};

export type AvailableToSpend = {
  availableMinor: bigint;
  budgetRemainingMinor: bigint | null;
  obligationsMinor: bigint;
  savingsMinor: bigint;
  allowanceMinor: bigint;
  dailyMinor: bigint;
  shortfallMinor: bigint;
  remainingDays: number;
};

function monthExpenseMinor(transactions: readonly Transaction[], start: DayKey, locale: Locale, currency: Currency): bigint {
  const days = new Set(monthDays(start, locale));
  const scoped = transactions.filter((tx) => {
    if (tx.smsBalanceOnly || tx.kind !== "expense") return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return days.has(key);
  });
  return summarizeTransactions(scoped, currency)[0]?.minor.expenses ?? BigInt(0);
}

export function spendingForecast(input: {
  transactions: readonly Transaction[];
  obligations: readonly UpcomingObligation[];
  locale: Locale;
  currency: Currency;
  today?: DayKey;
}): SpendingForecast {
  const today = input.today ?? todayKey();
  const days = monthDays(today, input.locale);
  const elapsed = Math.max(1, days.indexOf(today) + 1);
  const remainingDays = Math.max(0, days.length - elapsed);
  const recordedMinor = monthExpenseMinor(input.transactions, today, input.locale, input.currency);
  const monthSet = new Set(days);
  const committedMinor = input.obligations
    .filter((item) => item.direction === "out" && monthSet.has(dayKey(new Date(item.dueAt))) && item.dueAt >= new Date(`${today}T00:00:00`).getTime())
    .reduce((total, item) => total + BigInt(item.amountMinor), BigInt(0));
  const previous = monthExpenseMinor(input.transactions, shiftMonth(today, input.locale, -1), input.locale, input.currency);
  const limitedHistory = previous === BigInt(0) && recordedMinor === BigInt(0);
  const pace = elapsed > 0 ? (recordedMinor * BigInt(remainingDays)) / BigInt(elapsed) : BigInt(0);
  const estimatedMinor = limitedHistory ? committedMinor : pace;
  return {
    recordedMinor,
    committedMinor,
    estimatedMinor,
    projectedMinor: recordedMinor + committedMinor + estimatedMinor,
    remainingDays,
    limitedHistory,
  };
}

export function availableToSpend(input: {
  funding: FundingSnapshot;
  budget?: Budget;
  transactions: readonly Transaction[];
  goals: readonly SavingGoal[];
  goalEvents: readonly GoalEvent[];
  locale: Locale;
  today?: DayKey;
}): AvailableToSpend {
  const today = input.today ?? todayKey();
  const days = monthDays(today, input.locale);
  const remainingDays = Math.max(1, days.length - Math.max(0, days.indexOf(today)));
  const budgetRemainingMinor = input.budget
    ? budgetProgress(input.budget, input.transactions, input.locale, today).remainingMinor
    : null;
  const savingsMinor = input.goals
    .filter((goal) => goal.status === "active")
    .reduce((total, goal) => total + goalAllocatedMinor(goal, input.goalEvents), BigInt(0));
  const afterObligations = input.funding.availableMinor - input.funding.upcomingOutMinor - savingsMinor;
  const capped = budgetRemainingMinor === null
    ? afterObligations
    : afterObligations < budgetRemainingMinor ? afterObligations : budgetRemainingMinor;
  const allowanceMinor = capped;
  return {
    availableMinor: input.funding.availableMinor,
    budgetRemainingMinor,
    obligationsMinor: input.funding.upcomingOutMinor,
    savingsMinor,
    allowanceMinor,
    dailyMinor: allowanceMinor > BigInt(0) ? allowanceMinor / BigInt(remainingDays) : BigInt(0),
    shortfallMinor: allowanceMinor < BigInt(0) ? -allowanceMinor : BigInt(0),
    remainingDays,
  };
}

export function simulatePurchase(input: {
  amountMinor: bigint;
  spend: AvailableToSpend;
  funding: FundingSnapshot;
}): {
  availableAfterMinor: bigint;
  allowanceAfterMinor: bigint;
  budgetAfterMinor: bigint | null;
  shortfallMinor: bigint;
  obligationsMinor: bigint;
  savingsMinor: bigint;
} {
  const availableAfterMinor = input.funding.availableMinor - input.amountMinor;
  const allowanceAfterMinor = input.spend.allowanceMinor - input.amountMinor;
  const budgetAfterMinor = input.spend.budgetRemainingMinor === null
    ? null
    : input.spend.budgetRemainingMinor - input.amountMinor;
  const remaining = availableAfterMinor - input.funding.upcomingOutMinor - input.spend.savingsMinor;
  return {
    availableAfterMinor,
    allowanceAfterMinor,
    budgetAfterMinor,
    shortfallMinor: remaining < BigInt(0) ? -remaining : BigInt(0),
    obligationsMinor: input.funding.upcomingOutMinor,
    savingsMinor: input.spend.savingsMinor,
  };
}
