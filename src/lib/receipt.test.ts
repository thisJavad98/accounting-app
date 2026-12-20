import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { intakeReceipt, parseReceiptExtract } from "./receipt";
import type { Transaction } from "./types";

const extract = parseReceiptExtract({
  status: "ok",
  documentType: "bank",
  kind: { value: "expense", confidence: 0.8, source: "keyword" },
  amount: { value: 1250000, confidence: 0.92, source: "label" },
  currency: { value: "irr", confidence: 0.9, source: "label" },
  date: { value: "2026-03-03", confidence: 0.88, source: "calendar" },
  time: { value: "14:39", confidence: 0.84, source: "clock" },
  merchant: { value: null, confidence: 0, source: "none" },
  bank: { value: "بانک ملت", confidence: 0.8, source: "alias" },
  cardSuffix: { value: "1234", confidence: 0.8, source: "mask" },
  tracking: { value: "9988776655", confidence: 0.82, source: "label" },
  successful: { value: true, confidence: 0.9, source: "keyword" },
  items: [],
  warnings: [],
  lines: [{ text: "رسید کارت به کارت", confidence: 0.9 }],
  imageSha256: "c".repeat(64),
});

describe("receipt intake", () => {
  it("prepares a review draft without keeping OCR lines on the transaction", async () => {
    assert.ok(extract);
    const result = await intakeReceipt(extract, "IRT", [], []);
    assert.equal(result.status, "old");
    if (result.status !== "old" && result.status !== "ready") throw new Error("expected draft");
    assert.equal(result.tx.source, "receipt");
    assert.equal(result.tx.amount, 1250000);
    assert.equal(result.tx.originalCurrency, "IRR");
    assert.match(result.tx.receiptFingerprint ?? "", /^[a-f0-9]{64}$/);
    assert.equal("lines" in result.tx, false);
    assert.equal(result.review.lines[0], "رسید کارت به کارت");
  });

  it("rejects failed receipts and exact image duplicates", async () => {
    assert.ok(extract);
    const failed = parseReceiptExtract({ ...extract, status: "rejected", successful: { value: false, confidence: 0.9, source: "keyword" } });
    assert.ok(failed);
    assert.equal((await intakeReceipt(failed, "IRT", [], [])).status, "rejected");

    const first = await intakeReceipt(extract, "IRT", [], []);
    if (first.status !== "old" && first.status !== "ready") throw new Error("expected draft");
    const saved: Transaction = { ...first.tx };
    const again = await intakeReceipt(extract, "IRT", [saved], []);
    assert.equal(again.status, "duplicate");
  });

  it("leaves a low-confidence amount empty for review", async () => {
    assert.ok(extract);
    const weak = parseReceiptExtract({
      ...extract,
      amount: { value: 1250000, confidence: 0.4, source: "number" },
      warnings: ["ambiguous_amount"],
    });
    assert.ok(weak);
    const result = await intakeReceipt(weak, "IRT", [], []);
    if (result.status !== "old" && result.status !== "ready") throw new Error("expected draft");
    assert.equal(result.review.missingAmount, true);
    assert.equal(result.tx.amount, 0);
  });
});
