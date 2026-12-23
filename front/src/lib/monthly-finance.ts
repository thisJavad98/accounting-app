import { addDays, dayKey, formatMonth, fromDayKey, monthParts, monthStart, shiftMonth, type DayKey } from "./dates";
import { displayMinor, reportCurrency, summarizeTransactions, transactionCurrency, transactionMinor } from "./finance";
import type { CategoryId, Currency, Locale, Transaction } from "./types";

export function transactionsInDays(transactions: readonly Transaction[], first: DayKey, last: DayKey) {
  const lower = fromDayKey(first).setHours(0, 0, 0, 0);
  const upper = fromDayKey(addDays(last, 1)).setHours(0, 0, 0, 0);
  return transactions.filter((tx) => tx.at >= lower && tx.at < upper);
}

export function availableReportCurrencies(transactions: readonly Transaction[], preferred: Currency, irrPerUsd?: number | null) {
  const units = new Set(
    transactions.filter((tx) => !tx.smsBalanceOnly).map((tx) => reportCurrency(transactionCurrency(tx), preferred, irrPerUsd)),
  );
  const actual = [...units];
  if (actual.length === 0) return [preferred];
  return actual.sort((a, b) => Number(b === preferred) - Number(a === preferred) || a.localeCompare(b));
}

type TitleGroup = {
  key: string;
  title: string;
  category: CategoryId;
  total: bigint;
  count: number;
  ids: string[];
  allUnnecessary: boolean;
};

function greaterFirst(a: bigint, b: bigint) {
  return a === b ? 0 : a > b ? -1 : 1;
}

export function scopedMonthDetails(transactions: readonly Transaction[], currency: Currency, irrPerUsd?: number | null) {
  const entries = transactions
    .filter((tx) => !tx.smsBalanceOnly && reportCurrency(transactionCurrency(tx), currency, irrPerUsd) === currency)
    .sort((a, b) => b.at - a.at);
  const income = entries.filter((tx) => tx.kind === "income");
  const expenses = entries.filter((tx) => tx.kind === "expense");
  const unnecessaryTxs = expenses.filter((tx) => tx.unnecessary);

  const perDay = new Map<string, bigint>();
  const perTitle = new Map<string, TitleGroup>();
  const byDay = groupByDay(entries);
  const expensesByDay = groupByDay(expenses);
  const unnecessaryByDay = groupByDay(unnecessaryTxs);

  for (const [day, list] of expensesByDay) {
    for (const tx of list) {
      const minor = displayMinor(transactionMinor(tx), transactionCurrency(tx), currency, irrPerUsd).minor;
      perDay.set(day, (perDay.get(day) ?? BigInt(0)) + minor);
      const key = tx.title.trim() || "\u0000";
      const entry = perTitle.get(key) ?? {
        key,
        title: tx.title.trim(),
        category: tx.category,
        total: BigInt(0),
        count: 0,
        ids: [],
        allUnnecessary: true,
      };
      entry.total += minor;
      entry.count++;
      entry.ids.push(tx.id);
      if (!tx.unnecessary) entry.allUnnecessary = false;
      perTitle.set(key, entry);
    }
  }

  return {
    entries,
    income,
    expenses,
    perDay,
    byDay,
    expensesByDay,
    unnecessaryByDay,
    unnecessaryIds: unnecessaryTxs.map((tx) => tx.id),
    titles: [...perTitle.values()].sort((a, b) => greaterFirst(a.total, b.total)),
  };
}

function groupByDay(transactions: readonly Transaction[]) {
  const groups = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const key = dayKey(new Date(tx.at));
    const bucket = groups.get(key);
    if (bucket) bucket.push(tx);
    else groups.set(key, [tx]);
  }
  return groups;
}

export function monthlyAverage(expenses: bigint, elapsedDays: number): bigint {
  const elapsed = BigInt(Math.max(1, elapsedDays));
  return (expenses + elapsed / BigInt(2)) / elapsed;
}

export function projectedReduction(markedExpenses: bigint, percent: 25 | 50 | 75 | 100): bigint {
  return (markedExpenses * BigInt(percent) + BigInt(50)) / BigInt(100);
}

export function summarizeMonthlyReports(transactions: readonly Transaction[], today: DayKey, locale: Locale, currency: Currency, irrPerUsd?: number | null) {
  const groups = new Map<DayKey, Transaction[]>();
  const monthByDay = new Map<DayKey, DayKey>();

  function firstOfMonth(day: DayKey) {
    const known = monthByDay.get(day);
    if (known) return known;
    const { year, month } = monthParts(day, locale);
    const first = monthStart(year, month, locale);
    monthByDay.set(day, first);
    return first;
  }

  const currentMonth = firstOfMonth(today);
  let cursor = currentMonth;
  for (let i = 0; i < 6; i++) {
    groups.set(cursor, []);
    cursor = shiftMonth(cursor, locale, -1);
  }
  for (const tx of transactions) {
    const first = firstOfMonth(dayKey(new Date(tx.at)));
    const bucket = groups.get(first);
    if (bucket) bucket.push(tx);
    else groups.set(first, [tx]);
  }
  return [...groups].sort(([a], [b]) => b.localeCompare(a)).map(([start, entries]) => ({
    start,
    label: formatMonth(start, locale),
    isCurrent: start === currentMonth,
    totals: summarizeTransactions(entries, currency, "IRT", irrPerUsd),
  }));
}
