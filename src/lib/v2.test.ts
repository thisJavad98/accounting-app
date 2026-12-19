import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { budgetProgress } from "./budgets";
import { suggestCategory } from "./category-suggest";
import { canCreateBudget, canCreateSavingGoal, canUsePlusFeature, resolveEntitlement } from "./entitlements";
import { allocatableCashMinor, goalProgress, savingsDoubleCountGuard } from "./goals";
import { advancedInsights, basicInsights } from "./insights";
import { createCheckout, resetPaymentMemory, verifySandboxPayment } from "./payment-adapter";
import { readEntitlementCookie, signEntitlementCookie } from "./plus-cookie";
import { weekStart } from "./dates";
import { confirmScheduledPayment, generateUpcoming, scheduledId } from "./recurring";
import { positionFromLots, unrealizedMinor } from "./asset-lots";
import { monthlyWrapped, privacySafeShareText } from "./wrapped";
import { mergeRestore, migrateLegacy, openDatabase, readDatabase, saveV2Record } from "./database";
import { exportBackup, previewBackup } from "./backup";
import { tomanToRial } from "./plus-config";
import type { Transaction } from "./types";
import type { Budget, RecurringRule } from "./v2-types";

const expense = (id: string, amount: number, at: number, category = "grocery"): Transaction => ({
  id, kind: "expense", amount, originalCurrency: "IRT", source: "manual", at, title: id, note: "", category, bank: "", balance: null,
});

describe("v2 financial planning", () => {
  it("starts Persian weeks on Saturday and Gregorian weeks on Sunday", () => {
    assert.equal(weekStart("2026-12-19", "fa"), "2026-12-19");
    assert.equal(weekStart("2026-12-19", "en"), "2026-12-13");
  });

  it("excludes transfers from monthly budget spending", () => {
    const budget: Budget = {
      id: "b1", period: "month", start: "2026-12-01", amount: 1000, amountMinor: 10000, currency: "IRT",
      alertThreshold: 80, createdAt: 1, updatedAt: 1,
    };
    const at = new Date(2026, 11, 10, 12).getTime();
    const progress = budgetProgress(budget, [
      expense("food", 200, at),
      { ...expense("move", 500, at), kind: "transfer", category: "transfer" },
    ], "en", "2026-12-10");
    assert.equal(progress.spentMinor, BigInt(2000));
    assert.equal(progress.exceeded, false);
  });

  it("keeps goal allocations from increasing cash holdings", () => {
    const holdings = [{ id: "cash", kind: "cash" as const, quantity: 100, costBasis: 100, costBasisMinor: 1000, currency: "IRT" as const, at: 1 }];
    const goals = [{
      id: "g1", title: "Laptop", targetAmount: 80, targetAmountMinor: 800, currency: "IRT" as const,
      allocatedAmount: 40, allocatedAmountMinor: 400, status: "active" as const, createdAt: 1, updatedAt: 1,
    }];
    assert.equal(allocatableCashMinor(holdings, goals, []), BigInt(600));
    assert.equal(savingsDoubleCountGuard(BigInt(1000), BigInt(400)).combinedDisplayMinor, BigInt(1000));
    assert.equal(goalProgress(goals[0]).percent, 50);
  });

  it("suggests categories from local history and does not invent one without data", () => {
    assert.equal(suggestCategory("نان", []), null);
    const suggestion = suggestCategory("نان سنگک", [
      { ...expense("a", 10, 1), title: "نان سنگک", category: "grocery" },
      { ...expense("b", 12, 2), title: "نان سنگک", category: "grocery" },
    ]);
    assert.equal(suggestion?.category, "grocery");
  });

  it("does not create a completed payment from a due date alone", () => {
    const rule: RecurringRule = {
      id: "r1", title: "Rent", kind: "rent", amount: 10, amountMinor: 100, currency: "IRT", category: "home",
      interval: "monthly", nextDue: Date.now() - 1000, status: "active", createdAt: 1, updatedAt: 1,
    };
    const upcoming = generateUpcoming(rule, [], 45, Date.now());
    assert.ok(upcoming.every((item) => item.status === "upcoming" && !item.transactionId));
    const paid = confirmScheduledPayment(upcoming[0], "tx-1");
    assert.equal(paid.status, "paid");
    assert.equal(generateUpcoming(rule, [paid], 45, Date.now()).some((item) => item.id === scheduledId(rule.id, paid.dueAt)), false);
  });

  it("computes average-cost realized and unrealized results", () => {
    const position = positionFromLots([
      { id: "p1", holdingId: "h", kind: "purchase", quantity: 2, unitPrice: 10, fee: 0, feeMinor: 0, currency: "USD", at: 1 },
      { id: "s1", holdingId: "h", kind: "sale", quantity: 1, unitPrice: 15, fee: 0, feeMinor: 0, currency: "USD", at: 2 },
    ], "USD");
    assert.equal(position.quantity, 1);
    assert.ok(position.realizedMinor > BigInt(0));
    assert.equal(unrealizedMinor(position, null, "USD"), null);
  });

  it("hides wrapped amounts unless sharing is enabled", () => {
    const summary = monthlyWrapped([expense("g", 20, Date.now())], "en", "IRT");
    assert.ok(summary);
    assert.match(privacySafeShareText(summary!, "en", false), /hidden/);
  });

  it("returns no advanced forecast without enough history", () => {
    assert.equal(advancedInsights({ transactions: [expense("a", 1, Date.now())], locale: "en", currency: "IRT" }).length, 0);
    assert.equal(basicInsights({ transactions: [expense("a", 1, Date.now())], locale: "en", currency: "IRT" }).length, 0);
  });
});

describe("v2 entitlements and payments", () => {
  it("keeps free limits and expires plus without deleting access policy", () => {
    assert.equal(canCreateSavingGoal(1, { status: "free" }), false);
    assert.equal(canCreateBudget([], { period: "week" }, { status: "free" }), false);
    assert.equal(canUsePlusFeature("recurring", { status: "free" }), false);
    assert.equal(resolveEntitlement({ status: "plus-active", expiresAt: 1 }, 2).status, "plus-expired");
  });

  it("disables live checkout and rejects duplicate sandbox events", () => {
    resetPaymentMemory();
    const previous = process.env.DAKHL_PLUS_SANDBOX;
    delete process.env.DAKHL_PLUS_SANDBOX;
    delete process.env.ZARINPAL_MERCHANT_ID;
    assert.equal(createCheckout({ plan: "monthly", accountId: "local" }).status, "disabled");
    process.env.DAKHL_PLUS_SANDBOX = "1";
    const first = verifySandboxPayment({ checkoutId: "c1", plan: "monthly", eventId: "e1", paidAmountIrt: 99_000, now: 10 });
    const second = verifySandboxPayment({ checkoutId: "c1", plan: "monthly", eventId: "e1", paidAmountIrt: 99_000, now: 10 });
    assert.equal(first.entitlement.status, "plus-active");
    assert.equal(second.duplicate, true);
    if (previous === undefined) delete process.env.DAKHL_PLUS_SANDBOX;
    else process.env.DAKHL_PLUS_SANDBOX = previous;
  });

  it("converts toman prices to rial without inventing another rate", () => {
    assert.equal(tomanToRial(99_000), 990_000);
  });

  it("rejects a tampered plus cookie and expires cached plus", async () => {
    const signed = await signEntitlementCookie({ status: "plus-active", expiresAt: 50, verifiedAt: 10 }, "test-secret");
    assert.ok(signed);
    assert.equal((await readEntitlementCookie(signed!, 20, "test-secret"))?.status, "plus-active");
    assert.equal(await readEntitlementCookie(`${signed}x`, 20, "test-secret"), null);
    assert.equal((await readEntitlementCookie(signed!, 80, "test-secret"))?.status, "plus-expired");
  });
});

describe("v2 storage", () => {
  it("upgrades a v1 database, preserves transactions, and restores plus records", async () => {
    const name = `dakhl-v2-${crypto.randomUUID()}`;
    const db = await openDatabase(indexedDB, name);
    await migrateLegacy(db, "");
    await saveV2Record(db, "goals", {
      id: "goal-1", title: "Trip", targetAmount: 50, targetAmountMinor: 500, currency: "IRT",
      allocatedAmount: 0, allocatedAmountMinor: 0, status: "active", createdAt: 1, updatedAt: 1,
    });
    const snapshot = await readDatabase(db);
    assert.equal(snapshot.goals[0].id, "goal-1");
    const preview = previewBackup(exportBackup(snapshot), "IRT");
    assert.equal(preview.version, 3);
    const other = await openDatabase(indexedDB, `${name}-restore`);
    await migrateLegacy(other, "");
    const restored = await mergeRestore(other, preview.data);
    assert.ok(restored.added >= 1);
    assert.equal((await readDatabase(other)).goals[0].title, "Trip");
    db.close();
    other.close();
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  });
});
