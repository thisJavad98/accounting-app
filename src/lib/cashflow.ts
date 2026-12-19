import { addDays, dayKey, monthDays, weekDays, type DayKey } from "./dates";
import { minorToMoney, reportCurrency, transactionCurrency, transactionMinor } from "./finance";
import type { Currency, Locale, Transaction } from "./types";

export type CashflowPoint = {
  key: string;
  labelDay: DayKey;
  income: number;
  expenses: number;
  net: number;
};

export type CashflowView = "daily" | "weekly" | "monthly";

export function cashflowSeries(
  transactions: readonly Transaction[],
  view: CashflowView,
  locale: Locale,
  displayCurrency: Currency,
  today: DayKey,
): CashflowPoint[] {
  const buckets = new Map<string, { income: bigint; expenses: bigint; day: DayKey }>();
  const ensure = (key: string, day: DayKey) => {
    const current = buckets.get(key) ?? { income: BigInt(0), expenses: BigInt(0), day };
    buckets.set(key, current);
    return current;
  };

  if (view === "daily") {
    for (let i = 13; i >= 0; i--) {
      const day = addDays(today, -i);
      ensure(day, day);
    }
  } else if (view === "weekly") {
    for (let i = 7; i >= 0; i--) {
      const day = addDays(today, -i * 7);
      const start = weekDays(day, locale)[0];
      ensure(start, start);
    }
  } else {
    let cursor = today;
    for (let i = 0; i < 6; i++) {
      const days = monthDays(cursor, locale);
      ensure(days[0], days[0]);
      cursor = addDays(days[0], -1);
    }
  }

  for (const tx of transactions) {
    if (tx.smsBalanceOnly || tx.kind === "transfer") continue;
    const day = dayKey(new Date(tx.at));
    const key = view === "daily"
      ? day
      : view === "weekly"
        ? weekDays(day, locale)[0]
        : monthDays(day, locale)[0];
    const bucket = buckets.get(key);
    if (!bucket) continue;
    const currency = reportCurrency(transactionCurrency(tx), displayCurrency);
    if (currency !== displayCurrency && !(displayCurrency === "IRT" || displayCurrency === "IRR")) continue;
    let minor = transactionMinor(tx);
    const original = transactionCurrency(tx);
    if (original !== displayCurrency) {
      if (original === "IRR" && displayCurrency === "IRT") minor /= BigInt(10);
      else if (original === "IRT" && displayCurrency === "IRR") minor *= BigInt(10);
      else continue;
    }
    if (tx.kind === "income") bucket.income += minor;
    if (tx.kind === "expense") bucket.expenses += minor;
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, bucket]) => ({
      key,
      labelDay: bucket.day,
      income: minorToMoney(bucket.income, displayCurrency),
      expenses: minorToMoney(bucket.expenses, displayCurrency),
      net: minorToMoney(bucket.income - bucket.expenses, displayCurrency),
    }));
}
