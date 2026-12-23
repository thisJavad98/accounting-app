import assert from "node:assert/strict";
import test from "node:test";
import { formatDateInput, formatTimeInput, formatTimeText, parseDateInput, parseLocalTimestamp } from "./date-input";
import { addDays, formatMarketStamp } from "./dates";
import { moneyToMinor, summarizeTransactions } from "./finance";
import { parseAmountInput } from "./format";
import { dictionaries } from "./i18n";
import { indexTransactions, normalizeSearchText, queryTransactions } from "./transaction-query";
import type { Account, Settings, Transaction } from "./types";

const settings: Settings = {
  currency: "IRT", locale: "fa", theme: "system", favoriteCategories: [],
  customCategories: [{ id: "c_custom", name: "هزینه‌های کاری" }],
};
const account: Account = { id: "acct_demo", name: "کیف روزانه", bank: "بانک ملت", currency: "IRR", identifier: "3456" };

const tx = (id: string, patch: Partial<Transaction> = {}): Transaction => ({
  id, kind: "expense", amount: 1250.5, originalCurrency: "IRT", at: new Date(2026, 2, 21, 12).getTime(),
  title: "خريد نان", category: "food", note: "حساب آزمایشی", bank: "ملت", balance: null, ...patch,
});

test("search normalizes Arabic letters, digits, grouping, and English aliases", () => {
  assert.equal(normalizeSearchText("كِیف‌ ٢٠٢٦"), "کیف 2026");
  const rows = [tx("a", { accountId: account.id }), tx("b", { title: "گزارش ۲۰۲۶", bank: "سامان", category: "grocery", note: "", amount: 20 })];
  const { entries } = indexTransactions(rows, settings, [account], dictionaries);
  for (const query of ["خرید نان", "آزمايشی", "EATING OUT", "Mellat", "کیف روزانه", "٣٤٥٦", "۱٬۲۵۰٫۵", "١٢٬٥٠٥", "mellat 12,505"]) {
    assert.deepEqual(queryTransactions(entries, { query }).map((row) => row.id), ["a"], query);
  }
  assert.deepEqual(queryTransactions(entries, { query: "۲۰۲۶" }).map((row) => row.id), ["b"]);
});

test("search finds localized custom categories and accounts on transfer endpoints", () => {
  const rows = [tx("a", { kind: "transfer", category: "c_custom", bank: "", fromAccount: account.id, toAccount: "قلک" })];
  const { entries, banks, accounts } = indexTransactions(rows, settings, [account], dictionaries);
  assert.deepEqual(queryTransactions(entries, { query: "هزينه های كاری", kind: "transfer", bank: "ملت", account: `id:${account.id}` }), rows);
  assert.ok(banks.some((item) => item.key === "ملت"));
  assert.ok(accounts.some((item) => item.key === "legacy:قلک"));
});

test("combined filters preserve currency, source, type, and inclusive local dates", () => {
  const from = "2026-03-21";
  const next = addDays(from, 1);
  const rows = [
    tx("eligible", { amount: 12345, originalCurrency: "IRR", at: parseLocalTimestamp(from, "23:59", "en")!, source: "sms", unnecessary: true, accountId: account.id }),
    tx("next", { amount: 12345, originalCurrency: "IRR", at: parseLocalTimestamp(next, "00:00", "en")!, source: "sms", unnecessary: true, accountId: account.id }),
    tx("manual", { source: "manual", unnecessary: true, accountId: account.id }),
    tx("foreign", { amount: 123.45, originalCurrency: "USD", source: "sms", unnecessary: true, accountId: account.id }),
    tx("necessary", { amount: 12345, originalCurrency: "IRR", source: "sms", accountId: account.id }),
    tx("other", { amount: 12345, originalCurrency: "IRR", source: "sms", unnecessary: true, accountId: account.id, category: "grocery" }),
  ];
  const { entries } = indexTransactions(rows, settings, [account], dictionaries);
  const results = queryTransactions(entries, {
    source: "sms", kind: "expense", from, through: from, currency: "IRT", minimum: 12300, maximum: 12400,
    category: "food", bank: "ملت", account: `id:${account.id}`, classification: "unnecessary",
  });
  assert.deepEqual(results.map((row) => row.id), ["eligible"]);
  assert.equal(summarizeTransactions(results, "IRT")[0].expenses, 1234.5);
});

test("filtering and amount sorting do not treat balance reports or foreign money as expense", () => {
  const rows = [
    tx("a", { amount: 100, originalCurrency: "IRR", at: 1000 }),
    tx("b", { amount: 20, originalCurrency: "IRT", at: 2000 }),
    tx("c", { amount: 10, originalCurrency: "USD", at: 3000 }),
    tx("balance", { amount: 0, originalCurrency: "IRR", at: 4000, kind: "transfer", balance: 500, smsBalanceOnly: true }),
  ];
  const { entries } = indexTransactions(rows, settings, [], dictionaries);
  const ids = (results: Transaction[]) => results.map((row) => row.id);
  assert.deepEqual(ids(queryTransactions(entries, { sort: "oldest" })), ["a", "b", "c", "balance"]);
  assert.deepEqual(ids(queryTransactions(entries, { sort: "highest", kind: "expense" })), ["b", "a", "c"]);
  assert.deepEqual(ids(queryTransactions(entries, { sort: "lowest", kind: "expense" })), ["a", "b", "c"]);
  assert.deepEqual(ids(queryTransactions(entries, { kind: "balance" })), ["balance"]);
  assert.deepEqual(summarizeTransactions(queryTransactions(entries, { kind: "balance" })), []);
});

test("amount input validates sign, grouping, precision, and safe integer boundaries", () => {
  assert.equal(parseAmountInput("۱۲٬۳۴۵٫۱", "IRT"), null);
  assert.equal(parseAmountInput("۱۲٬۳۴۵", "IRT"), 12345);
  assert.equal(moneyToMinor(parseAmountInput("١٢٫٣٤", "USD")!, "USD"), 1234);
  assert.equal(parseAmountInput("0.10", "USD"), 0.1);
  assert.equal(parseAmountInput("3.0", "IRR"), 3);
  for (const input of ["-12", "1,20", "3.4.5", "1e3", "abc12", "0.01", "9007199254740991.1"]) {
    assert.equal(parseAmountInput(input, "IRT"), null, input);
  }
});

test("Jalali dates round-trip and Gregorian dates reject calendar overflows", () => {
  assert.equal(parseDateInput("۱۴۰۴/۰۱/۰۱", "fa"), "2025-03-21");
  assert.equal(parseDateInput("١٤٠٣/١٢/٣٠", "fa"), "2025-03-20");
  assert.equal(formatDateInput("2025-03-20", "fa"), "۱۴۰۳/۱۲/۳۰");
  assert.equal(parseDateInput("۱۴۰۴/۱۲/۳۰", "fa"), null);
  assert.equal(parseDateInput("1404/07/31", "fa"), null);
  assert.equal(parseDateInput("2024-02-29", "en"), "2024-02-29");
  assert.equal(parseDateInput("2025-02-29", "en"), null);
  assert.equal(parseLocalTimestamp("۱۴۰۴/۰۱/۰۱", "٢٤:٠٠", "fa"), null);
  assert.equal(formatTimeInput(parseLocalTimestamp("۱۴۰۴/۰۱/۰۱", "١٣:٠٧", "fa")!), "13:07");
  assert.equal(formatTimeText("13:07", "fa"), "۱۳:۰۷");
  assert.equal(formatTimeText("۱۳:۰۷", "en"), "13:07");
  assert.match(formatMarketStamp("2026-11-23T11:28:18Z", "fa"), /[۰-۹]/);
  assert.doesNotMatch(formatMarketStamp("2026-11-23 11:28:18", "fa"), /[0-9]/);
  assert.match(formatMarketStamp("2026-11-23 11:28:18", "en"), /2026/);
});
