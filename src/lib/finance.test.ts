import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayKey, monthDays } from "./dates";
import { formatMinorMoney, formatMoneyInput, jalaliToGregorian, localizeDigits, parseAmount, parseMoney, toLatinDigits } from "./format";
import { convertMoney, moneyToMinor, recordedAccountMovement, summarizeTransactions } from "./finance";
import { computeBankInventories } from "./inventory";
import { monthlyAverage, projectedReduction, transactionsInDays } from "./monthly-finance";
import type { Transaction } from "./types";

const spend: Transaction = {
  id: "synthetic-expense",
  kind: "expense",
  amount: 0.1,
  originalCurrency: "USD",
  at: new Date(2026, 2, 21, 12).getTime(),
  title: "Test expenses",
  note: "",
  category: "food",
  bank: "",
  balance: null,
  accountId: "test-usd",
};

describe("exact financial reporting", () => {
  it("parses rial/toman and foreign minor units without rounding or using a foreign rate", () => {
    assert.equal(moneyToMinor(0.1, "IRT"), 1);
    assert.equal(moneyToMinor(0.01, "IRT"), null);
    assert.equal(moneyToMinor(0.1, "IRR"), null);
    assert.equal(moneyToMinor(125.11, "EUR"), 12511);
    assert.equal(moneyToMinor(Number.MAX_SAFE_INTEGER, "IRT"), null);
    assert.equal(convertMoney(11001, "IRR", "IRT"), 1100.1);
    assert.equal(convertMoney(1100.1, "IRT", "IRR"), 11001);
    assert.equal(convertMoney(2, "USD", "EUR"), null);
    assert.equal(convertMoney(2, "USD", "IRT"), null);
    assert.equal(parseMoney("۱٬۱۰۰٫۱", "IRT"), 0);
    assert.equal(parseMoney("۱٬۱۰۰", "IRT"), 1100);
    assert.equal(formatMinorMoney(BigInt(2511), "en", "IRT"), "251");
    assert.equal(parseMoney("١٢٫٣٤", "EUR"), 12.34);
    assert.equal(parseMoney("90071992547409.91", "EUR"), 0);
    assert.equal(parseMoney(formatMoneyInput("-10", "en", "IRT"), "IRT"), 0);
    assert.equal(formatMoneyInput("1.11", "en", "IRT"), "1");
    assert.equal(formatMoneyInput("1250000", "en", "IRR"), "1,250,000");
    assert.equal(parseMoney("1.11", "IRT"), 0);
    assert.equal(parseAmount("-35"), 0);
    assert.equal(toLatinDigits("۱۲٣٤"), "1234");
    assert.equal(localizeDigits("1.1.0", "fa"), "۱.۱.۰");
    assert.equal(localizeDigits("۱۲۳۴", "en"), "1234");
    assert.equal(formatMinorMoney(BigInt("900719925474099199"), "en", "USD"), "9,007,199,254,740,991.99");
    assert.equal(formatMinorMoney(BigInt(-1), "en", "USD"), "-0.01");
  });

  it("uses decimal-safe totals, separates currencies and excludes internal moves and balance-only messages", () => {
    const history: Transaction[] = [
      spend,
      { ...spend, id: "repeat", amount: 0.2, unnecessary: true },
      { ...spend, id: "income", kind: "income", amount: 1.09 },
      { ...spend, id: "transfer", kind: "transfer", amount: 50, fromAccount: "test-usd", toAccount: "test-other" },
      { ...spend, id: "rial", originalCurrency: "IRR", amount: 1001 },
      { ...spend, id: "toman", originalCurrency: "IRT", amount: 100.1 },
      { ...spend, id: "balance", originalCurrency: "IRT", amount: 0, balance: 1234, smsBalanceOnly: true },
    ];
    const [usd, toman] = summarizeTransactions(history, "IRT");
    assert.equal(usd.expenses, 0.3);
    assert.equal(usd.income, 1.09);
    assert.equal(usd.net, 0.79);
    assert.equal(usd.unnecessary, 0.2);
    assert.equal(usd.scenarioNet, 0.99);
    assert.equal(usd.necessary, 0.1);
    assert.equal(usd.transfers, 50);
    assert.equal(usd.categoryExpenses.get("food"), BigInt(30));
    assert.equal(toman.expenses, 200.2);
    assert.equal(toman.count, 2);
    assert.equal(recordedAccountMovement(history, "test-usd", "IRT").get("USD"), BigInt(-4921));
    const converted = summarizeTransactions(history, "USD", "IRT", 1000);
    assert.equal(converted.length, 1);
    assert.equal(converted[0].currency, "USD");
    assert.equal(converted[0].expenses, 2.3);

    const before = summarizeTransactions(history, "IRT")[0];
    const after = summarizeTransactions(history.map((tx) => ({ ...tx, unnecessary: false })), "IRT")[0];
    assert.equal(after.net, before.net);
    assert.equal(after.expenses, before.expenses);
    assert.equal(after.scenarioNet, after.net);
  });

  it("uses inclusive local days with a Jalali month, a monetary average and a separate projection", () => {
    const [year, month, day] = jalaliToGregorian(1405, 1, 1);
    const first = new Date(year, month - 1, day);
    const start = first.getTime();
    const days = monthDays(dayKey(first), "fa");
    assert.equal(days.length, 31);
    assert.equal(days[0], dayKey(first));
    const matches = transactionsInDays([
      { ...spend, at: start - 1, id: "previous" },
      { ...spend, at: start, id: "start" },
      { ...spend, at: new Date(year, month - 1, day + days.length).getTime() - 1, id: "last" },
      { ...spend, at: new Date(year, month - 1, day + days.length).getTime(), id: "next" },
    ], days[0], days[days.length - 1]);
    assert.deepEqual(matches.map(({ id }) => id), ["start", "last"]);
    assert.equal(monthlyAverage(BigInt(303), 2), BigInt(152));
    assert.equal(projectedReduction(BigInt(303), 50), BigInt(152));
  });

  it("keeps one latest balance per bank and still sums unidentified rows", () => {
    const history: Transaction[] = [
      { ...spend, id: "a1", bank: "بانک نمونه", accountId: "account-a", originalCurrency: "IRR", balance: 1111 },
      { ...spend, id: "duplicate-a", bank: "نمونه", accountId: "account-a", originalCurrency: "IRR", balance: 3333, at: spend.at + 60_000, smsAt: spend.at - 1 },
      { ...spend, id: "b2", bank: "نمونه", accountId: "account-b", originalCurrency: "IRT", balance: 200.5 },
      { ...spend, id: "bank-unresolved", bank: "نمونه", accountId: undefined, originalCurrency: "IRT", balance: 777 },
      { ...spend, id: "unknown", accountId: undefined, originalCurrency: "IRT", balance: 999 },
      { ...spend, id: "eur", bank: "Example", accountId: "account-eur", originalCurrency: "EUR", balance: 9.02 },
    ];
    const summary = computeBankInventories(history, "IRT");
    assert.equal(summary.items.length, 3);
    assert.equal(summary.items.find((item) => item.bank === "نمونه")?.id, "bank-unresolved");
    assert.equal(summary.items.some((item) => item.id === "duplicate-a" || item.id === "a1" || item.id === "b2"), false);
    assert.equal(summary.items.some((item) => item.id === "unknown"), true);
    assert.deepEqual([...summary.totals], [["IRT", BigInt(17760)], ["EUR", BigInt(902)]]);
    const listed = new Map<string, bigint>();
    for (const item of summary.items) listed.set(item.currency, (listed.get(item.currency) ?? BigInt(0)) + item.balanceMinor);
    assert.deepEqual([...summary.totals], [...listed]);
  });
});
