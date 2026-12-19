import assert from "node:assert/strict";
import { dayKey, formatMonth, monthDays, sameMonth, shiftMonth } from "../src/lib/dates";
import { summarizeMonthlyReports } from "../src/lib/monthly-finance";
import type { Transaction } from "../src/lib/types";

const today = "2026-12-19";
const locale = "fa";

function dataset(size: number): Transaction[] {
  return Array.from({ length: size }, (_, i) => ({
    id: `benchmark-${i}`,
    title: `Synthetic entry ${i % 40}`,
    amount: 100 + i % 10_000,
    kind: i % 15 === 0 ? "transfer" : i % 10 === 0 ? "income" : "expense",
    originalCurrency: "IRT",
    category: i % 3 === 0 ? "food" : "other",
    at: new Date(2026, 11, 19 - i % 360, 12).getTime(),
    unnecessary: i % 7 === 0,
    note: "",
    bank: "",
    balance: null,
  }));
}

/** Reproduces the ReportsView aggregation before V1.5. */
function baseline(transactions: Transaction[]) {
  const starts = new Set<string>();
  let cursor = monthDays(today, locale)[0];
  for (let i = 0; i < 6; i++) {
    starts.add(cursor);
    cursor = shiftMonth(cursor, locale, -1);
  }
  for (const tx of transactions) starts.add(monthDays(dayKey(new Date(tx.at)), locale)[0]);
  return [...starts].sort().reverse().map((start) => {
    const days = new Set(monthDays(start, locale));
    const entries = transactions.filter((tx) => days.has(dayKey(new Date(tx.at))));
    const income = entries.filter((tx) => tx.kind === "income");
    const expense = entries.filter((tx) => tx.kind === "expense");
    const unnecessary = expense.filter((tx) => tx.unnecessary);
    return {
      start,
      label: formatMonth(start, locale),
      isCurrent: sameMonth(start, today, locale),
      count: entries.length,
      income: income.reduce((sum, tx) => sum + tx.amount, 0),
      expenses: expense.reduce((sum, tx) => sum + tx.amount, 0),
      unnecessary: unnecessary.reduce((sum, tx) => sum + tx.amount, 0),
    };
  });
}

function medianRuntime(run: () => unknown) {
  const times = Array.from({ length: 5 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  });
  return times.sort((a, b) => a - b)[2];
}

for (const size of [1000, 10000]) {
  const entries = dataset(size);
  const old = () => baseline(entries);
  const improved = () => summarizeMonthlyReports(entries, today, locale, "IRT");
  assert.deepEqual(improved().map(({ start, label, isCurrent, totals }) => ({
    start,
    label,
    isCurrent,
    count: totals[0]?.count ?? 0,
    income: totals[0]?.income ?? 0,
    expenses: totals[0]?.expenses ?? 0,
    unnecessary: totals[0]?.unnecessary ?? 0,
  })), old());
  console.log(`${size} transactions, median of 5 runs: baseline ${medianRuntime(old).toFixed(2)} ms, V1.5 ${medianRuntime(improved).toFixed(2)} ms`);
}
