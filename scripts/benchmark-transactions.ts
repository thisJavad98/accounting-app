import assert from "node:assert/strict";
import { dictionaries } from "../src/lib/i18n";
import { indexTransactions, queryTransactions } from "../src/lib/transaction-query";
import type { Account, Settings, Transaction } from "../src/lib/types";

const settings: Settings = {
  currency: "IRT", locale: "fa", theme: "system", favoriteCategories: [], customCategories: [],
};
const accounts: Account[] = [
  { id: "acct_wallet", name: "کیف روزانه", bank: "ملت", currency: "IRT" },
  { id: "acct_usd", name: "حساب دلار", bank: "سامان", currency: "USD" },
];

function dataset(size: number): Transaction[] {
  return Array.from({ length: size }, (_, i) => {
    const account = accounts[i % accounts.length];
    return {
      id: `synthetic-${i}`, kind: i % 7 === 0 ? "income" : "expense",
      title: i % 3 === 0 ? "خريد آزمایشی" : "Synthetic entry", note: "Synthetic data only",
      amount: 100 + i, at: new Date(2026, 11, 19 - i % 365, 12, i % 60).getTime(),
      originalCurrency: account.currency, bank: account.bank, accountId: account.id,
      category: i % 3 === 0 ? "shopping" : "other", balance: null, source: i % 3 === 0 ? "sms" : "manual",
    };
  });
}

function measurements(repetitions: number, run: () => void) {
  for (let i = 0; i < 3; i++) run();
  const times = Array.from({ length: repetitions }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return `median ${times[Math.floor(repetitions / 2)].toFixed(2)} ms, p95 ${times[Math.ceil(repetitions * 0.95) - 1].toFixed(2)} ms`;
}

for (const size of [1000, 10000]) {
  const rows = dataset(size);
  const index = indexTransactions(rows, settings, accounts, dictionaries);
  const criteria = { query: "خرید ملت", source: "sms", kind: "expense", sort: "highest" } as const;
  const results = queryTransactions(index.entries, criteria);
  assert.equal(results.length, rows.filter((row) => row.category === "shopping" && row.bank === "ملت" && row.kind === "expense").length);
  assert.ok(results.every((row, i) => i === 0 || results[i - 1].amount >= row.amount));
  console.log(`${size} records, index (15 runs): ${measurements(15, () => { indexTransactions(rows, settings, accounts, dictionaries); })}`);
  console.log(`${size} records, combined search/filter/sort (30 runs): ${measurements(30, () => { queryTransactions(index.entries, criteria); })}`);
}
