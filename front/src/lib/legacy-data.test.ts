import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateSync } from "fflate";
import { serializeCustomCategories, serializeFavoriteCategories } from "./categories";
import { prepareLegacy } from "./legacy-data";

function encode(value: unknown): string {
  const bytes = deflateSync(new TextEncoder().encode(JSON.stringify(value)), { level: 9 });
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `z${btoa(binary)}`;
}

const expense = ["legacy-expense", 0, 12500, 1_773_000_000, "نان", "صبحانه", "food", "ملت", 80_000, 1];
const income = ["legacy-income", 1, 4_000_000, 1_773_100_000, "حقوق", "", "salary", "", null];
const transfer = ["legacy-transfer", 2, 50_000, 1_773_200_000, "جابجایی", "", "transfer", "سامان", null, 0, "جاری", "پس‌انداز"];
const holding = ["legacy-gold", 1, 2, 42_000_000, 1_773_000_000, 21_000_000, 2000, "نمونه"];

describe("legacy cookie migration input", () => {
  it("preserves ids, amounts, dates, categories, transfers and holdings", () => {
    const payload = encode([expense, income, transfer]);
    const prepared = prepareLegacy({
      dk_tn: "1",
      dk_t0: payload,
      dk_sav: encode([holding]),
      dk_cur: "IRT",
      dk_lang: "fa",
      dk_theme: "dark",
      dk_cat: serializeCustomCategories([{ id: "c_work", name: "کاری" }]),
      dk_fav: serializeFavoriteCategories(["food", "c_work"], [{ id: "c_work", name: "کاری" }]),
    });
    assert.equal(prepared.issues.length, 0);
    assert.deepEqual(prepared.transactions.map((row) => row.id), ["legacy-expense", "legacy-income", "legacy-transfer"]);
    assert.equal(prepared.transactions[0].amount, 12500);
    assert.equal(prepared.transactions[0].originalCurrency, "IRT");
    assert.equal(prepared.transactions[0].at, 1_773_000_000_000);
    assert.equal(prepared.transactions[0].unnecessary, true);
    assert.equal(prepared.transactions[2].fromAccount, "جاری");
    assert.equal(prepared.transactions[2].toAccount, "پس‌انداز");
    assert.equal(prepared.holdings[0].id, "legacy-gold");
    assert.equal(prepared.holdings[0].soot, 2000);
    assert.equal(prepared.settings.theme, "dark");
    assert.equal(prepared.settings.customCategories[0].name, "کاری");
  });

  it("keeps valid rows and records issues for malformed or conflicting records", () => {
    const prepared = prepareLegacy({
      dk_tn: "1",
      dk_t0: encode([
        expense,
        ["broken"],
        expense,
        ["legacy-expense", 0, 1, 1_773_000_000, "دیگر", "", "food", "", null],
      ]),
      dk_cur: "IRT",
    });
    assert.equal(prepared.transactions.length, 1);
    assert.equal(prepared.transactions[0].amount, 12500);
    assert.ok(prepared.issues.some((issue) => issue.reason === "invalid-record"));
    assert.ok(prepared.issues.some((issue) => issue.reason === "conflicting-id"));
  });

  it("does not invent records from an unreadable payload", () => {
    const prepared = prepareLegacy({ dk_tn: "1", dk_t0: "znot-valid", dk_cur: "IRT" });
    assert.deepEqual(prepared.transactions, []);
    assert.deepEqual(prepared.issues, [{ entity: "transactions", reason: "unreadable-payload" }]);
  });

  it("treats an empty cookie jar as an empty ledger", () => {
    const prepared = prepareLegacy({});
    assert.deepEqual(prepared.transactions, []);
    assert.deepEqual(prepared.holdings, []);
    assert.equal(prepared.settings.currency, "IRT");
    assert.equal(prepared.issues.length, 0);
  });
});
