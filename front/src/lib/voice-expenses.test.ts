import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportBackup, previewBackup } from "./backup";
import { computeBankInventories } from "./inventory";
import { DEFAULT_SETTINGS } from "./records";
import type { Transaction } from "./types";
import { parseVoiceExpenses as parse } from "./voice-expenses";

describe("Persian voice expense review", () => {
  it("keeps numbers, banks and categories with the correct purchase", () => {
    const rows = parse("برای ناهار صد و پنجاه هزار تومان از بانک ملت پرداخت کردم. برای تاکسی هشتاد هزار تومن از بانک ملی دادم.");
    assert.deepEqual(rows.map((r) => [r.title, r.amount, r.currency, r.bank, r.category]), [
      ["ناهار", 150000, "IRT", "بانک ملت", "food"],
      ["تاکسی", 80000, "IRT", "بانک ملی ایران", "transport"],
    ]);
  });
  it("recognizes amount-first speech, Arabic spelling, digits and bank aliases", () => {
    const rows = parse("با كارت ملي ١٬۲۵۰٬۰۰۰ ریال نان خریدم و ۸۰ هزار تومن قهوه از بلو بانک");
    assert.deepEqual(rows.map((r) => [r.title, r.amount, r.currency, r.bank]), [
      ["نان", 1250000, "IRR", "بانک ملی ایران"], ["قهوه", 80000, "IRT", "بلوبانک"],
    ]);
  });
  it("handles scales, half units and quantities", () => {
    assert.equal(parse("یک میلیون و دویست و پنجاه هزار تومن برای کفش")[0].amount, 1250000);
    assert.equal(parse("دو میلیون و نیم تومان اجاره")[0].amount, 2500000);
    assert.equal(parse("یه کیلو گوشت ۱٫۵ میلیون تومن")[0].amount, 1500000);
    assert.deepEqual(parse("دو تا نون بیست هزار تومن و سه تا شیر ۴۰هزارتومن").map((r) => r.amount), [20000, 40000]);
  });
  it("uses a shared bank only for an explicitly grouped payment", () => {
    const rows = parse("نان سی هزار تومان و شیر پنجاه هزار تومان، همه رو از بانک ملت دادم");
    assert.deepEqual(rows.map((r) => r.bank), ["بانک ملت", "بانک ملت"]);
  });
  it("does not invent a missing bank, amount or scale", () => {
    assert.deepEqual(parse("ساعت ده رفتم دو تا نون خریدم"), []);
    assert.deepEqual(parse("نان صفر تومان"), []);
    assert.equal(parse("ناهار سد و پنجای هزار تومان")[0].amount, null);
    assert.equal(parse("کفش یه میلیون و دویز هزار تومان")[0].amount, null);
    assert.equal(parse("شیر پنجا هزار تومن")[0].amount, 50000);
    assert.equal(parse("بنزین 200 هز\nار تومان")[0].amount, 200000);
    assert.equal(parse("ناهار سد و پنجاه هزار تومان")[0].amount, 150000);
    assert.deepEqual(parse("ناهارصد و پنجاه هزار تومان از بانک ملت").map((r) => [r.title, r.amount, r.bank]), [["ناهار", 150000, "بانک ملت"]]);
    assert.deepEqual(parse("چای سی هزار و دو تا نان بیست هزار تومن").map((r) => r.amount), [30000, 20000]);
    assert.equal(parse("کرایه پنجاه تومن")[0].checkAmount, true);
    assert.equal(parse("ناهار یک میلیون و دویست تومن")[0].checkAmount, true);
    assert.equal(parse("نان ۲۵۰۰۰ از بانک نامعلوم")[0].ambiguousBank, true);
    assert.equal(parse("نان ۲۵۰۰۰ از ملت یا ملی")[0].ambiguousBank, true);
    assert.equal(parse("قهوه ۷۰۰۰۰ از ملت و نان ۲۰۰۰۰")[1].bank, "");
  });
});

describe("confirmed voice expense balances", () => {
  const report: Transaction = {
    id: "statement", kind: "transfer", at: 10, title: "", category: "transfer", amount: 0, note: "",
    source: "sms", bank: "ملت", balance: 10000000, originalCurrency: "IRR", smsBalanceOnly: true,
  };
  const spend: Transaction = {
    id: "confirmed", kind: "expense", at: 11, title: "شیر", category: "grocery", amount: 50000, note: "",
    source: "voice", bank: "بانک ملت", balance: null, originalCurrency: "IRT",
  };
  const balance = (...rows: Transaction[]) => computeBankInventories(rows).items[0]?.balance;
  it("deducts once per confirmed transaction, supports edits and deletion, and resets on newer reports", () => {
    assert.equal(balance(report, spend, { ...spend, id: "2", originalCurrency: "IRR" }), 945000);
    assert.equal(balance({ ...spend, amount: 60000 }, report), 940000);
    assert.equal(balance(report), 1000000);
    assert.equal(balance(report, spend, { ...report, id: "new", at: 12, balance: 5500000 }), 550000);
    assert.equal(report.balance, 10000000);
  });
  it("never fabricates a balance or modifies unrelated reports", () => {
    assert.equal(balance(spend), undefined);
    for (const patch of [{ bank: "ملی" }, { bank: "" }, { originalCurrency: "USD" }, { at: 9 }, { source: "manual" }] as Partial<Transaction>[]) {
      assert.equal(balance(report, { ...spend, ...patch }), 1000000);
    }
    assert.equal(balance({ ...report, bank: "", accountId: "a" }, { ...spend, bank: "", accountId: "a" }), 950000);
  });
  it("recalculates the same balance from a backup", () => {
    const json = exportBackup({ settings: DEFAULT_SETTINGS, accounts: [], holdings: [], transactions: [report, spend] });
    const data = previewBackup(json, "IRT").data;
    assert.equal(balance(...data.transactions), 950000);
  });
});
