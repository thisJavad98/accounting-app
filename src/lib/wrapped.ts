import { monthDays, shiftMonth, todayKey, type DayKey } from "./dates";
import { summarizeTransactions } from "./finance";
import type { Currency, Locale, Transaction } from "./types";

export type WrappedSummary = {
  income: number;
  expenses: number;
  count: number;
  topCategory: string | null;
  previousExpenses: number | null;
  currency: Currency;
};

export function monthlyWrapped(
  transactions: readonly Transaction[],
  locale: Locale,
  currency: Currency,
  today: DayKey = todayKey(),
): WrappedSummary | null {
  const days = new Set(monthDays(today, locale));
  const inMonth = transactions.filter((tx) => {
    if (tx.smsBalanceOnly) return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return days.has(key);
  });
  if (!inMonth.length) return null;
  const summary = summarizeTransactions(inMonth, currency)[0];
  if (!summary) return null;
  const top = [...summary.categoryExpenses].sort((a, b) => (a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1))[0];
  const previousDays = new Set(monthDays(shiftMonth(today, locale, -1), locale));
  const previous = transactions.filter((tx) => {
    if (tx.smsBalanceOnly) return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return previousDays.has(key);
  });
  const previousSummary = previous.length ? summarizeTransactions(previous, currency)[0] : undefined;
  return {
    income: summary.income,
    expenses: summary.expenses,
    count: summary.count,
    topCategory: top?.[0] ?? null,
    previousExpenses: previousSummary?.expenses ?? null,
    currency: summary.currency,
  };
}

export function annualWrapped(
  transactions: readonly Transaction[],
  currency: Currency,
  year = new Date().getFullYear(),
): WrappedSummary | null {
  const inYear = transactions.filter((tx) => !tx.smsBalanceOnly && new Date(tx.at).getFullYear() === year);
  if (!inYear.length) return null;
  const summary = summarizeTransactions(inYear, currency)[0];
  if (!summary) return null;
  const top = [...summary.categoryExpenses].sort((a, b) => (a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1))[0];
  return {
    income: summary.income,
    expenses: summary.expenses,
    count: summary.count,
    topCategory: top?.[0] ?? null,
    previousExpenses: null,
    currency: summary.currency,
  };
}

export function privacySafeShareText(summary: WrappedSummary, locale: Locale, showAmounts: boolean): string {
  if (!showAmounts) {
    return locale === "fa"
      ? `خلاصهٔ ماه دخل: ${summary.count} تراکنش ثبت‌شده. مبلغ‌ها پنهان است.`
      : `Dakhl monthly recap: ${summary.count} recorded transactions. Amounts are hidden.`;
  }
  return locale === "fa"
    ? `خلاصهٔ ماه دخل: درآمد ${summary.income}، خرج ${summary.expenses}، ${summary.count} تراکنش.`
    : `Dakhl monthly recap: income ${summary.income}, expenses ${summary.expenses}, ${summary.count} transactions.`;
}
