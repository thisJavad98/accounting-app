import assert from "node:assert/strict";
import { test } from "node:test";
import { exportBackup, previewBackup } from "./backup";
import { fromDayKey } from "./dates";
import { summarizeTransactions } from "./finance";
import { DEFAULT_SETTINGS, validateSettings, validateTransaction } from "./records";
import { expenseLine, spendingStatus } from "./spending";
import type { SpendingPlan, Transaction } from "./types";

const plan: SpendingPlan = {
  enabled: true, limitMinor: 1000, currency: "IRT", level: "steady", calendar: "fa",
  start: "2026-03-18", assistant: true, cat: "katayoun", sound: true,
};
function tx(amount: number, at = plan.start): Transaction {
  return {
    id: "entry", at: fromDayKey(at).getTime(), amount, originalCurrency: "IRT",
    kind: "expense", category: "food", title: "", note: "", bank: "", balance: null,
  };
}

test("first period includes the full starting day and the last day of Esfand, then resets at Nowruz", () => {
  const entries = [tx(50, "2026-03-17"), tx(20), tx(5, "2026-03-20"), tx(35, "2026-03-21")];
  const status = spendingStatus(plan, entries, "2026-03-20");
  assert.equal(status.start, plan.start);
  assert.equal(status.end, "2026-03-20");
  assert.equal(status.spent, BigInt(250));
  assert.equal(status.remaining, BigInt(750));
  assert.equal(expenseLine(plan, entries[0], status), "logged");
  const next = spendingStatus(plan, entries, "2026-03-22");
  assert.equal(next.start, "2026-03-21");
  assert.equal(next.spent, BigInt(350));
  assert.equal(spendingStatus({ ...plan, calendar: "en" }, entries, plan.start).end, "2026-03-31");
});

test("all levels escalate to the exact cap and overspending", () => {
  for (const [level, watch, warn] of [["gentle", 80, 95], ["steady", 60, 85], ["strict", 40, 70]] as const) {
    const mood = (n: number) => spendingStatus({ ...plan, level }, [tx(n)], plan.start).mood;
    assert.equal(mood(watch - 1), "good");
    assert.equal(mood(watch), "watch");
    assert.equal(mood(warn), "warn");
    assert.equal(mood(100), "limit");
    assert.equal(mood(101), "over");
  }
});

test("only costs count, with exact rials, optional exchange rates and no reactions when disabled", () => {
  const entries: Transaction[] = [
    { ...tx(1), kind: "income" }, { ...tx(2), kind: "transfer" }, { ...tx(3), smsBalanceOnly: true },
    { ...tx(51), originalCurrency: "IRR" }, { ...tx(1), originalCurrency: "USD" },
  ];
  const status = spendingStatus(plan, entries, plan.start);
  assert.equal(status.spent, BigInt(51));
  assert.equal(status.skipped, 1);
  assert.equal(spendingStatus(plan, entries, plan.start, 800).spent, BigInt(851));
  for (const row of entries.slice(0, 3)) assert.equal(expenseLine(plan, row, status), null);
  assert.equal(expenseLine(plan, entries[4], status), "logged");
  assert.equal(expenseLine({ ...plan, assistant: false }, tx(2), status), null);
  assert.equal(expenseLine({ ...plan, enabled: false }, tx(2), status), null);
});

test("settings and backups accept previous versions and validate the optional spending plan", () => {
  const settings = { ...DEFAULT_SETTINGS, spendingPlan: plan };
  const json = exportBackup({ settings, accounts: [], holdings: [], transactions: [] });
  assert.deepEqual(previewBackup(json, "IRT").data.settings?.spendingPlan, plan);
  assert.equal(validateSettings(DEFAULT_SETTINGS).spendingPlan, undefined);
  for (const invalid of [{ start: "2026-02-31" }, { limitMinor: 0 }, { level: "unknown" }, { cat: "../other" }]) {
    assert.throws(() => validateSettings({ ...settings, spendingPlan: { ...plan, ...invalid } }));
  }
});

test("an excluded expense stays in reports and backups without affecting the plan or assistant", () => {
  const excluded = { ...tx(80), title: "Refundable deposit", source: "manual", excludeFromSpendingPlan: true } as const;
  const json = exportBackup({ settings: DEFAULT_SETTINGS, accounts: [], holdings: [], transactions: [excluded] });
  const [restored] = previewBackup(json, "IRT").data.transactions;
  assert.equal(restored.excludeFromSpendingPlan, true);
  const entries = [restored, { ...tx(20), id: "lunch" }];
  assert.equal(summarizeTransactions(entries)[0].expenses, 100);
  const status = spendingStatus(plan, entries, plan.start);
  assert.equal(status.percent, 20);
  assert.equal(expenseLine(plan, restored, status), null);
  assert.equal(spendingStatus(plan, [{ ...restored, originalCurrency: "USD" }], plan.start).skipped, 0);
  assert.equal(validateTransaction({ ...excluded, kind: "income" }).excludeFromSpendingPlan, undefined);
  assert.throws(() => validateTransaction({ ...excluded, excludeFromSpendingPlan: "false" }));
});
