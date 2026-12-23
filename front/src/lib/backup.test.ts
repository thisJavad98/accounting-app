import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BackupError, exportBackup, previewBackup, transactionCsv } from "./backup";
import { ledgerTotals } from "./records";
import type { Settings, Transaction } from "./types";

const settings: Settings = {
  locale: "en",
  theme: "light",
  currency: "IRT",
  customCategories: [],
  favoriteCategories: [],
};

const expense: Transaction = {
  id: "tx-1",
  kind: "expense",
  amount: 12.34,
  originalCurrency: "USD",
  source: "manual",
  at: Date.UTC(2026, 2, 21, 9, 7),
  title: "=CMD",
  note: "plus, comma",
  category: "food",
  bank: "بانک ملت",
  balance: null,
};

describe("backup, restore preview and CSV", () => {
  it("round-trips a version 2 backup with the same ids and totals", () => {
    const json = exportBackup({
      settings,
      accounts: [{ id: "acct-1", name: "Wallet", bank: "Mellat", currency: "USD" }],
      holdings: [{ id: "hold-1", kind: "cash", quantity: 10, costBasis: 10, currency: "IRT", at: expense.at }],
      transactions: [{ ...expense, accountId: "acct-1" }],
    }, new Date("2026-09-17T00:00:00Z"));
    const preview = previewBackup(json, "IRT");
    assert.equal(preview.version, 2);
    assert.equal(preview.data.transactions[0].id, "tx-1");
    assert.deepEqual(
      ledgerTotals(preview.data.transactions, preview.data.holdings),
      ledgerTotals([{ ...expense, accountId: "acct-1", amountMinor: 1234, createdAt: undefined }], preview.data.holdings),
    );
  });

  it("accepts a legacy version 1 backup and rejects corrupted or unsupported files", () => {
    const legacy = previewBackup(JSON.stringify({
      app: "dakhl",
      version: 1,
      transactions: [["legacy-1", 0, 1500, 1_773_000_000, "نان", "", "food", "", null]],
    }), "IRT");
    assert.equal(legacy.version, 1);
    assert.equal(legacy.data.transactions[0].id, "legacy-1");
    assert.equal(legacy.data.transactions[0].amount, 1500);
    assert.throws(() => previewBackup("{", "IRT"), (error: unknown) => error instanceof BackupError && error.code === "invalid");
    assert.throws(() => previewBackup(JSON.stringify({ app: "other", version: 2 }), "IRT"), (error: unknown) => error instanceof BackupError && error.code === "unsupported");
  });

  it("round-trips a receipt transaction without requiring a new backup version", () => {
    const receipt: Transaction = {
      ...expense,
      id: "receipt-1",
      source: "receipt",
      originalCurrency: "IRR",
      amount: 1250000,
      receiptFingerprint: "e".repeat(64),
    };
    const preview = previewBackup(exportBackup({ settings, accounts: [], holdings: [], transactions: [receipt] }), "IRT");
    assert.equal(preview.version, 2);
    assert.equal(preview.data.transactions[0].source, "receipt");
    assert.equal(preview.data.transactions[0].receiptFingerprint, receipt.receiptFingerprint);
  });

  it("writes UTF-8 CSV with escaped Persian text and formula protection", () => {
    const csv = transactionCsv([expense], settings, []);
    assert.equal(csv.startsWith("\uFEFF"), true);
    assert.match(csv, /بانک ملت/);
    assert.match(csv, /"\'=CMD"/);
    assert.match(csv, /"plus, comma"/);
    assert.match(csv, /USD/);
  });
});
