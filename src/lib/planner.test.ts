import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { budgetHistory, budgetProgress } from "./budgets";
import { cashflowSeries } from "./cashflow";
import { rememberCategory, suggestCategory } from "./category-suggest";
import { deleteRecord, migrateSchemaV2, openDatabase, readDatabase, saveAccount, saveRecords } from "./database";
import { goalProgress } from "./goals";
import { accountBalance, LEGACY_ACCOUNT_ID, openingFromActual, totalBalanceHistory } from "./ledger";
import { netWorthSnapshot } from "./net-worth";
import { migratePlannerData } from "./migrate-v2";
import { DEFAULT_SETTINGS } from "./records";
import { categoryAllocations, validateSplits } from "./splits";
import { findDuplicateTag } from "./tags";
import { buildTransferRecords, validateTransferDraft } from "./transfers";
import type { Account, Budget, SavingsGoal, Transaction } from "./types";

const expense = (id: string, patch: Partial<Transaction> = {}): Transaction => ({
  id,
  kind: "expense",
  amount: 100,
  originalCurrency: "IRT",
  amountMinor: 1000,
  source: "manual",
  at: Date.UTC(2026, 8, 15, 12),
  title: "اسنپ",
  note: "",
  category: "other",
  bank: "",
  balance: null,
  ...patch,
});

describe("V2 planner engines", () => {
  it("migrates unassigned rows onto a default account without inventing an opening balance", () => {
    const migrated = migratePlannerData({
      transactions: [expense("tx-1")],
      accounts: [],
      holdings: [],
      settings: DEFAULT_SETTINGS,
    }, 1);
    assert.equal(migrated.data.accounts[0].id, LEGACY_ACCOUNT_ID);
    assert.equal(migrated.data.accounts[0].openingBalance, null);
    assert.equal(migrated.data.transactions[0].accountId, LEGACY_ACCOUNT_ID);
    const again = migratePlannerData(migrated.data, 2);
    assert.equal(again.data.accounts.filter((account) => account.id === LEGACY_ACCOUNT_ID).length, 1);
    assert.equal(again.report.assignedTransactions, 0);
  });

  it("computes ledger balances from opening amounts, transfers, and adjustments", () => {
    const accounts: Account[] = [
      { id: "a", name: "A", bank: "", currency: "IRT", openingBalance: 50, openingBalanceMinor: 500 },
      { id: "b", name: "B", bank: "", currency: "IRT", openingBalance: 0, openingBalanceMinor: 0 },
    ];
    const transactions: Transaction[] = [
      expense("e1", { accountId: "a", amount: 10, amountMinor: 100 }),
      { ...expense("i1"), kind: "income", accountId: "a", amount: 20, amountMinor: 200, category: "salary" },
      { ...expense("t1"), kind: "transfer", amount: 5, amountMinor: 50, category: "transfer", fromAccount: "a", toAccount: "b" },
    ];
    const a = accountBalance(accounts[0], transactions, [{
      id: "adj", accountId: "a", amount: 1, amountMinor: 10, currency: "IRT", at: 1, note: "fix", createdAt: 1, updatedAt: 1,
    }], accounts);
    const b = accountBalance(accounts[1], transactions, [], accounts);
    assert.equal(a.balance, 56);
    assert.equal(b.balance, 5);
  });

  it("rejects identical transfer endpoints and records fees separately", () => {
    const accounts: Account[] = [
      { id: "a", name: "A", bank: "", currency: "IRT" },
      { id: "b", name: "B", bank: "", currency: "IRT" },
    ];
    assert.equal(validateTransferDraft({
      fromAccount: "a", toAccount: "a", amount: 10, currency: "IRT", at: 1, title: "x",
    }, accounts), "same-account");
    const rows = buildTransferRecords({
      fromAccount: "a", toAccount: "b", amount: 10, currency: "IRT", at: 1, title: "move", fee: 1,
    }, 10);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].kind, "transfer");
    assert.equal(rows[1].kind, "expense");
    assert.equal(rows[1].transferFee, true);
  });

  it("requires split amounts to equal the parent expense", () => {
    const tx = expense("s1", {
      amount: 200,
      amountMinor: 2000,
      splits: [
        { category: "grocery", amount: 120, amountMinor: 1200 },
        { category: "home", amount: 80, amountMinor: 800 },
      ],
    });
    assert.equal(validateSplits(tx)?.length, 2);
    assert.equal(categoryAllocations(tx).reduce((sum, row) => sum + row.minor, BigInt(0)), BigInt(2000));
    assert.throws(() => validateSplits({ ...tx, splits: [{ category: "grocery", amount: 10, amountMinor: 100 }] }));
  });

  it("derives budget spend from matching expenses and ignores transfers", () => {
    const budget: Budget = {
      id: "b1", name: "Food", amount: 100, amountMinor: 1000, currency: "IRT", period: "monthly",
      start: "2026-09-01", category: "food", recurring: true, thresholds: [50, 80, 100],
      createdAt: 1, updatedAt: 1,
    };
    const progress = budgetProgress(budget, [
      expense("f1", { category: "food", amount: 40, amountMinor: 400, at: new Date(2026, 8, 15, 12).getTime() }),
      { ...expense("t1"), kind: "transfer", category: "transfer", amount: 40, amountMinor: 400, at: new Date(2026, 8, 15, 12).getTime() },
    ], "en", "IRT", "2026-09-15");
    assert.equal(progress.spent, 40);
    assert.equal(progress.remaining, 60);
  });

  it("tracks goal contributions without treating them as expenses", () => {
    const goal: SavingsGoal = {
      id: "g1", name: "سفر", kind: "travel", targetAmount: 100, targetAmountMinor: 1000,
      startingAmount: 10, startingAmountMinor: 100, currency: "IRT", status: "active", createdAt: 1, updatedAt: 1,
    };
    const progress = goalProgress(goal, [{
      id: "c1", goalId: "g1", amount: 20, amountMinor: 200, currency: "IRT", at: 2, mode: "allocate", createdAt: 2,
    }]);
    assert.equal(progress.saved, 30);
    assert.equal(progress.remaining, 70);
  });

  it("suggests categories from local rules and remembers corrections", () => {
    const suggestion = suggestCategory({
      title: "اسنپ", history: [], memory: [], customs: [],
    });
    assert.equal(suggestion?.category, "transport");
    const memory = rememberCategory([], "نانوایی", "grocery", 5);
    const learned = suggestCategory({ title: "نانوایی سنگک", history: [], memory: [memory], customs: [] });
    assert.equal(learned?.category, "grocery");
    assert.equal(learned?.reason, "history");
  });

  it("prevents duplicate normalized tag names", () => {
    const tags = [{ id: "t1", name: "سفر", createdAt: 1, updatedAt: 1 }];
    assert.equal(findDuplicateTag(tags, "سفر")?.id, "t1");
    assert.equal(findDuplicateTag(tags, "كاري"), undefined);
  });

  it("builds a daily cash-flow series that excludes transfers", () => {
    const series = cashflowSeries([
      expense("e", { at: new Date(2026, 8, 15, 12).getTime(), amount: 10, amountMinor: 100 }),
      { ...expense("i"), kind: "income", category: "salary", amount: 30, amountMinor: 300, at: new Date(2026, 8, 15, 13).getTime() },
      { ...expense("t"), kind: "transfer", category: "transfer", amount: 50, amountMinor: 500, at: new Date(2026, 8, 15, 14).getTime() },
    ], "daily", "en", "IRT", "2026-09-15");
    const today = series.find((point) => point.key === "2026-09-15");
    assert.equal(today?.income, 30);
    assert.equal(today?.expenses, 10);
    assert.equal(today?.net, 20);
  });

  it("upgrades an IndexedDB ledger to schema 2 idempotently", async () => {
    const db = await openDatabase(indexedDB, `dakhl-v2-${crypto.randomUUID()}`);
    await saveRecords(db, [expense("live-1")]);
    const first = await migrateSchemaV2(db);
    const second = await migrateSchemaV2(db);
    const snapshot = await readDatabase(db);
    assert.equal(first.version, 2);
    assert.deepEqual(second, first);
    assert.equal(snapshot.transactions[0].accountId, LEGACY_ACCOUNT_ID);
    assert.equal(snapshot.accounts[0].openingBalance, null);
    assert.ok(snapshot.tags.length >= 1);
    db.close();
  });

  it("derives an opening balance from a stated current amount without guessing history", () => {
    const account: Account = { id: "a", name: "A", bank: "", currency: "IRT", openingBalance: null };
    const opening = openingFromActual(account, 80, [
      expense("e1", { accountId: "a", amount: 20, amountMinor: 200 }),
    ], [], [account]);
    assert.equal(opening?.openingBalance, 100);
  });

  it("treats an empty portfolio as recorded account assets without requiring prices", () => {
    const snapshot = netWorthSnapshot({
      accounts: [{ id: "a", name: "A", bank: "", currency: "IRT", openingBalance: 50, openingBalanceMinor: 500 }],
      transactions: [],
      adjustments: [],
      holdings: [],
      prices: null,
      currency: "IRT",
    });
    assert.equal(snapshot.netWorth, 50);
    assert.equal(snapshot.assets, 0);
    assert.equal(snapshot.stalePrices, false);
  });

  it("builds a total account-balance history across live accounts", () => {
    const accounts: Account[] = [
      { id: "a", name: "A", bank: "", currency: "IRT", openingBalance: 10, openingBalanceMinor: 100 },
      { id: "b", name: "B", bank: "", currency: "IRT", openingBalance: 20, openingBalanceMinor: 200 },
    ];
    const history = totalBalanceHistory(accounts, [
      expense("e1", { accountId: "a", amount: 5, amountMinor: 50, at: new Date(2026, 8, 15, 12).getTime() }),
    ], [], ["2026-09-14", "2026-09-15"], "IRT");
    assert.equal(history[0].balance, 30);
    assert.equal(history[1].balance, 25);
  });

  it("returns recent budget periods for history", () => {
    const budget: Budget = {
      id: "b1", name: "Food", amount: 100, amountMinor: 1000, currency: "IRT", period: "monthly",
      start: "2026-09-01", recurring: true, thresholds: [50, 80, 100], createdAt: 1, updatedAt: 1,
    };
    const rows = budgetHistory(budget, [
      expense("f1", { category: "food", amount: 40, amountMinor: 400, at: new Date(2026, 8, 15, 12).getTime() }),
    ], "en", "IRT", 2, "2026-09-15");
    assert.equal(rows.length, 2);
    assert.equal(rows[0].spent, 40);
  });

  it("deletes a transfer together with its linked fee", async () => {
    const db = await openDatabase(indexedDB, `dakhl-v2-${crypto.randomUUID()}`);
    await saveAccount(db, { id: "a", name: "A", bank: "", currency: "IRT" });
    await saveAccount(db, { id: "b", name: "B", bank: "", currency: "IRT" });
    const rows = buildTransferRecords({
      fromAccount: "a", toAccount: "b", amount: 10, currency: "IRT", at: 1, title: "move", fee: 1,
    }, 20);
    await saveRecords(db, rows, undefined, "add");
    const removed = await deleteRecord(db, rows[0].id);
    assert.equal(removed?.length, 2);
    assert.equal((await readDatabase(db)).transactions.length, 0);
    db.close();
  });
});
