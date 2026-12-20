import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { deflateSync } from "fflate";
import {
  classifyExpenses, clearReportedBalance, deleteRecord, mergeRestore, migrateLegacy, openDatabase, readDatabase,
  readMigrationRecovery, saveAccount, saveRecords, saveReportedBalance,
} from "./database";
import { computeBankInventories } from "./inventory";
import { ledgerTotals } from "./records";
import type { Transaction } from "./types";

const names: string[] = [];

function encode(value: unknown): string {
  const bytes = deflateSync(new TextEncoder().encode(JSON.stringify(value)), { level: 9 });
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `z${btoa(binary)}`;
}

async function freshDb() {
  const name = `dakhl-test-${crypto.randomUUID()}`;
  names.push(name);
  return openDatabase(indexedDB, name);
}

afterEach(async () => {
  await Promise.all(names.splice(0).map((name) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  })));
});

const sample = (id: string, patch: Partial<Transaction> = {}): Transaction => ({
  id,
  kind: "expense",
  amount: 12.5,
  originalCurrency: "USD",
  source: "manual",
  at: Date.UTC(2026, 2, 21, 12),
  title: "Synthetic lunch",
  note: "",
  category: "food",
  bank: "",
  balance: null,
  ...patch,
});

describe("IndexedDB ledger", () => {
  it("migrates an empty cookie jar without creating records", async () => {
    const db = await freshDb();
    const report = await migrateLegacy(db, "dk_lang=en; dk_theme=light");
    const snapshot = await readDatabase(db);
    assert.equal(report.transactionCount, 0);
    assert.equal(snapshot.transactions.length, 0);
    assert.equal(snapshot.settings.locale, "en");
    db.close();
  });

  it("migrates legacy cookies once and keeps totals on repeat", async () => {
    const db = await freshDb();
    const cookies = [
      "dk_tn=1",
      `dk_t0=${encode([["keep-id", 0, 2500, 1_773_000_000, "نان", "", "food", "ملت", null]])}`,
      `dk_sav=${encode([["cash-1", 0, 100, 100, 1_773_000_000, null, 0, ""]])}`,
      "dk_cur=IRT",
    ].join("; ");
    const first = await migrateLegacy(db, cookies);
    const second = await migrateLegacy(db, cookies);
    const snapshot = await readDatabase(db);
    assert.equal(first.transactionCount, 1);
    assert.equal(second.transactionCount, 1);
    assert.equal(snapshot.transactions[0].id, "keep-id");
    assert.equal(snapshot.transactions[0].amount, 2500);
    assert.equal(snapshot.holdings[0].id, "cash-1");
    assert.deepEqual(first.totals, ledgerTotals(snapshot.transactions, snapshot.holdings));
    db.close();
  });

  it("retries cleanly after a failed migration left no report", async () => {
    const db = await freshDb();
    await assert.rejects(() => migrateLegacy(db, `dk_tn=1; dk_t0=${encode([{
      id: "broken-link", kind: "expense", amount: 10, at: 1_773_000_000_000, title: "x", note: "",
      category: "food", bank: "", balance: null, accountId: "missing-account",
    }])}`));
    assert.equal((await readDatabase(db)).migration, null);
    assert.equal((await readDatabase(db)).transactions.length, 0);
    const cookies = `dk_tn=1; dk_t0=${encode([["retry-id", 0, 900, 1_773_000_000, "retry", "", "food", "", null]])}`;
    const report = await migrateLegacy(db, cookies);
    const snapshot = await readDatabase(db);
    assert.equal(report.transactionCount, 1);
    assert.deepEqual(snapshot.transactions.map((row) => row.id), ["retry-id"]);
    db.close();
  });

  it("keeps a recovery copy when a legacy row is invalid", async () => {
    const db = await freshDb();
    const cookies = `dk_tn=1; dk_t0=${encode([["ok", 0, 10, 1_773_000_000, "ok", "", "food", "", null], ["bad"]])}`;
    const report = await migrateLegacy(db, cookies);
    const recovery = await readMigrationRecovery(db);
    const snapshot = await readDatabase(db);
    assert.equal(snapshot.transactions.length, 1);
    assert.ok(report.issues.some((issue) => issue.reason === "invalid-record"));
    assert.equal(recovery.length, 1);
    assert.match(recovery[0].cookies.dk_t0, /^z/);
    db.close();
  });

  it("creates, updates, classifies and deletes without rewriting SMS metadata", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    const sms: Transaction = sample("sms-1", {
      source: "sms",
      smsFingerprint: "a".repeat(64),
      smsAccountSuffix: "1234",
      importedAt: 10,
      smsAt: 20,
      originalCurrency: "IRR",
      amount: 12505,
    });
    await saveRecords(db, [sms], undefined, "add");
    const [saved] = (await readDatabase(db)).transactions;
    const [updated] = await saveRecords(db, [{ ...saved, title: "Edited", amount: 13000, amountMinor: 13000, originalCurrency: "IRR" }]);
    assert.equal(updated.title, "Edited");
    assert.equal(updated.smsFingerprint, sms.smsFingerprint);
    assert.equal(updated.source, "sms");
    await classifyExpenses(db, ["sms-1"], true);
    const classified = (await readDatabase(db)).transactions[0];
    assert.equal(classified.unnecessary, true);
    assert.equal(classified.amount, 13000);
    const erased = await deleteRecord(db, "sms-1", classified.updatedAt);
    assert.equal(erased?.id, "sms-1");
    assert.equal((await readDatabase(db)).transactions.length, 0);
    db.close();
  });

  it("rejects an exact SMS fingerprint duplicate and still allows a different payment", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    const first = sample("one", { source: "sms", smsFingerprint: "b".repeat(64), originalCurrency: "IRT", amount: 100 });
    const sameSms = sample("two", { source: "sms", smsFingerprint: "b".repeat(64), originalCurrency: "IRT", amount: 100 });
    const other = sample("three", { source: "sms", smsFingerprint: "c".repeat(64), originalCurrency: "IRT", amount: 100 });
    await saveRecords(db, [first], undefined, "add");
    await assert.rejects(() => saveRecords(db, [sameSms], undefined, "add"));
    await saveRecords(db, [other], undefined, "add");
    assert.equal((await readDatabase(db)).transactions.length, 2);
    db.close();
  });

  it("rejects an exact receipt fingerprint duplicate and keeps the image out of the record", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    const first = sample("receipt-1", { source: "receipt", receiptFingerprint: "d".repeat(64), originalCurrency: "IRR", amount: 1250000 });
    const same = sample("receipt-2", { source: "receipt", receiptFingerprint: "d".repeat(64), originalCurrency: "IRR", amount: 1250000 });
    await saveRecords(db, [first], undefined, "add");
    await assert.rejects(() => saveRecords(db, [same], undefined, "add"));
    const [saved] = (await readDatabase(db)).transactions;
    assert.equal(saved.source, "receipt");
    assert.equal(saved.receiptFingerprint, first.receiptFingerprint);
    assert.equal("image" in saved, false);
    db.close();
  });

  it("merges a backup without duplicating existing ids or changing totals of kept rows", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    await saveRecords(db, [sample("keep", { amount: 9.5 })], undefined, "add");
    const before = ledgerTotals((await readDatabase(db)).transactions, []);
    const result = await mergeRestore(db, {
      transactions: [sample("keep", { amount: 9.5 }), sample("new", { amount: 1.25 })],
      accounts: [],
      holdings: [],
    });
    const snapshot = await readDatabase(db);
    assert.equal(result.added, 1);
    assert.equal(result.skipped, 1);
    assert.equal(snapshot.transactions.length, 2);
    assert.equal(snapshot.transactions.find((row) => row.id === "keep")?.amount, 9.5);
    assert.notDeepEqual(ledgerTotals(snapshot.transactions, []), before);
    db.close();
  });
});

it("commits one concurrent SMS confirmation and preserves the fingerprint on backup and restore", async () => {
  const { intakeSms } = await import("./sms-intake");
  const { exportBackup, previewBackup } = await import("./backup");
  const raw = "بانک ملت\nخرید ۱٬۰۰۰ ریال\nمرجع ABC0000\n2026-03-21 09:30";
  const first = await intakeSms(raw, "IRT", [], [], "shortcut");
  const second = await intakeSms(raw, "IRR", [], [], "clipboard");
  assert.ok(first.status === "old" && second.status === "old");
  const db = await freshDb();
  const restored = await freshDb();
  try {
    const contenders = await Promise.allSettled([
      saveRecords(db, [first.tx], undefined, "add"),
      saveRecords(db, [second.tx], undefined, "add"),
    ]);
    assert.equal(contenders.filter((result) => result.status === "fulfilled").length, 1);
    const snapshot = await readDatabase(db);
    assert.equal(snapshot.transactions.length, 1);
    const backup = exportBackup(snapshot);
    assert.equal(backup.includes(raw), false);
    assert.equal(backup.includes("ABC0000"), false);
    await mergeRestore(restored, previewBackup(backup, "IRT").data);
    assert.equal((await intakeSms(raw, "USD", (await readDatabase(restored)).transactions)).status, "duplicate");
    assert.equal((await mergeRestore(restored, previewBackup(backup, "IRT").data)).skipped, 1);
  } finally {
    db.close();
    restored.close();
  }
});

describe("reported balances", () => {
  it("adds, updates, and deletes a balance without changing a spending record", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    await saveRecords(db, [sample("spend-1", { amount: 12.5, originalCurrency: "USD", accountId: undefined })], undefined, "add");
    const created = await saveReportedBalance(db, {
      id: "balance-1",
      balance: 44005,
      balanceCurrency: "IRR",
      at: Date.UTC(2026, 2, 21, 12),
      title: "Balance",
      bank: "Test Bank",
    });
    assert.equal(created.smsBalanceOnly, true);
    assert.equal(created.amount, 0);
    const spend = (await readDatabase(db)).transactions.find((tx) => tx.id === "spend-1");
    assert.equal(spend?.amount, 12.5);
    assert.equal(spend?.balance, null);

    await saveRecords(db, [{
      ...spend!,
      balance: 1000,
      balanceCurrency: "IRR",
      amount: 12.5,
      originalCurrency: "USD",
    }]);
    const withBalance = (await readDatabase(db)).transactions.find((tx) => tx.id === "spend-1")!;
    assert.equal(withBalance.balance, null);

    const attached = await saveReportedBalance(db, {
      id: "spend-1",
      expectedVersion: withBalance.updatedAt,
      balance: 2500,
      balanceCurrency: "USD",
      at: withBalance.at,
    });
    assert.equal(attached.amount, 12.5);
    assert.equal(attached.kind, "expense");
    assert.equal(attached.title, "Synthetic lunch");
    assert.equal(attached.balance, 2500);

    const cleared = await clearReportedBalance(db, "spend-1", attached.updatedAt);
    assert.deepEqual(cleared.removedIds, []);
    const kept = (await readDatabase(db)).transactions.find((tx) => tx.id === "spend-1")!;
    assert.equal(kept.amount, 12.5);
    assert.equal(kept.balance, null);
    assert.equal((await readDatabase(db)).transactions.some((tx) => tx.id === "balance-1"), true);

    const removed = await clearReportedBalance(db, "balance-1", created.updatedAt);
    assert.deepEqual(removed.removedIds, ["balance-1"]);
    const remaining = (await readDatabase(db)).transactions;
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, "spend-1");
    assert.equal(remaining[0].amount, 12.5);
    db.close();
  });

  it("removes every hidden balance for the same account so the list and total drop", async () => {
    const db = await freshDb();
    await migrateLegacy(db, "");
    await saveAccount(db, { id: "acct-mellat", name: "ملت", bank: "ملت", currency: "IRT" });
    await saveAccount(db, { id: "acct-other", name: "ملی", bank: "ملی", currency: "IRT" });
    await saveRecords(db, [sample("spend-1", {
      amount: 12.5,
      originalCurrency: "IRT",
      accountId: "acct-mellat",
      bank: "ملت",
    })], undefined, "add");
    const older = await saveReportedBalance(db, {
      id: "balance-old",
      balance: 10000,
      balanceCurrency: "IRT",
      at: Date.UTC(2026, 2, 21, 8),
      accountId: "acct-mellat",
      bank: "ملت",
      title: "ملت",
    });
    const newer = await saveReportedBalance(db, {
      id: "balance-new",
      balance: 25000,
      balanceCurrency: "IRT",
      at: Date.UTC(2026, 2, 21, 9),
      accountId: "acct-mellat",
      bank: "ملت",
      title: "ملت",
    });
    await saveReportedBalance(db, {
      id: "balance-other",
      balance: 7000,
      balanceCurrency: "IRT",
      at: Date.UTC(2026, 2, 21, 10),
      accountId: "acct-other",
      bank: "ملی",
      title: "ملی",
    });
    const spend = (await readDatabase(db)).transactions.find((tx) => tx.id === "spend-1")!;
    await saveReportedBalance(db, {
      id: "spend-1",
      expectedVersion: spend.updatedAt,
      balance: 25000,
      balanceCurrency: "IRT",
      at: spend.at,
    });

    const before = await readDatabase(db);
    const shown = computeBankInventories(before.transactions, "IRT", before.accounts);
    assert.equal(shown.items.find((item) => item.accountId === "acct-mellat")?.balance, 25000);
    assert.equal(shown.totals.get("IRT"), BigInt(320000));

    const cleared = await clearReportedBalance(db, "spend-1");
    assert.equal(cleared.removedIds.includes("balance-old"), true);
    assert.equal(cleared.removedIds.includes("balance-new"), true);
    const after = await readDatabase(db);
    const kept = after.transactions.find((tx) => tx.id === "spend-1")!;
    assert.equal(kept.amount, 12.5);
    assert.equal(kept.balance, null);
    assert.equal(after.transactions.some((tx) => tx.id === "balance-old" || tx.id === "balance-new"), false);
    assert.equal(after.transactions.some((tx) => tx.id === "balance-other"), true);
    const summary = computeBankInventories(after.transactions, "IRT", after.accounts);
    assert.equal(summary.items.some((item) => item.accountId === "acct-mellat"), false);
    assert.equal(summary.totals.get("IRT"), BigInt(70000));
    assert.equal(older.smsBalanceOnly, true);
    assert.equal(newer.smsBalanceOnly, true);
    db.close();
  });
});
