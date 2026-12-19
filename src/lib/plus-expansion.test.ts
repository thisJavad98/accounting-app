import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canSettle, collectCalendarObligations, collectObligations, expandCommitment, settleCommitment } from "./commitments";
import { monthDays } from "./dates";
import { evaluateFunding } from "./funding";
import { availableToSpend, simulatePurchase, spendingForecast } from "./forecast";
import { dueReminders } from "./reminders";
import { advancedPortfolio } from "./portfolio-advanced";
import { positionFromLots } from "./asset-lots";
import type { Commitment } from "./v2-types";
import type { Transaction } from "./types";

const commitment = (patch: Partial<Commitment> = {}): Commitment => ({
  id: "c1", title: "Rent", type: "rent", amount: 1000, amountMinor: 10000, currency: "IRT",
  dueAt: Date.now() + 3 * 24 * 60 * 60 * 1000, interval: "once", reminderDays: [7, 3, 1, 0],
  status: "pending", createdAt: 1, updatedAt: 1, ...patch,
});

const cashTx = (balance: number, at = Date.now()): Transaction => ({
  id: "bal", kind: "expense", amount: 1, amountMinor: 10, originalCurrency: "IRT", source: "manual",
  at, title: "balance", note: "", category: "other", bank: "Mellat", balance, balanceMinor: balance * 10,
  balanceCurrency: "IRT", accountId: "acc-1",
});

describe("plus expansion planning", () => {
  it("does not mark a cheque paid just because the due date arrived", () => {
    const cheque = commitment({ type: "cheque", chequeDirection: "outgoing", dueAt: Date.now() - 1000 });
    assert.equal(cheque.status, "pending");
    assert.equal(expandCommitment(cheque, 45, Date.now()).every((item) => item.status === "pending"), true);
  });

  it("walks commitments in date order instead of reusing the starting balance", () => {
    const now = Date.now();
    const first = commitment({ id: "a", amountMinor: 6000, dueAt: now + 86400000 });
    const second = commitment({ id: "b", title: "Bill", type: "bill", amountMinor: 6000, dueAt: now + 2 * 86400000 });
    const obligations = collectObligations({
      commitments: [first, second], scheduledPayments: [], recurringRules: [], debts: [], now,
    });
    const funding = evaluateFunding({
      transactions: [cashTx(1000, now)],
      accounts: [{ id: "acc-1", name: "Main", bank: "Mellat", currency: "IRT" }],
      holdings: [],
      obligations,
      currency: "IRT",
      now,
    });
    assert.equal(funding.availableMinor, BigInt(10000));
    assert.equal(funding.upcomingOutMinor, BigInt(12000));
    assert.equal(funding.shortfallMinor, BigInt(2000));
    assert.equal(funding.state, "shortfall");
    assert.equal(funding.steps[0].shortfall, false);
    assert.equal(funding.steps[1].shortfall, true);
  });

  it("keeps expected incoming cheques out of confirmed funds", () => {
    const incoming = commitment({
      type: "cheque", chequeDirection: "incoming", amountMinor: 50000, title: "Cheque in",
    });
    const outgoing = commitment({ id: "out", amountMinor: 8000 });
    const funding = evaluateFunding({
      transactions: [cashTx(1000)],
      accounts: [],
      holdings: [],
      obligations: collectObligations({
        commitments: [incoming, outgoing], scheduledPayments: [], recurringRules: [], debts: [],
      }),
      currency: "IRT",
    });
    assert.equal(funding.expectedInMinor, BigInt(50000));
    assert.equal(funding.availableMinor, BigInt(10000));
    assert.equal(funding.shortfallMinor, BigInt(0));
  });

  it("excludes gold holdings from liquid funds", () => {
    const funding = evaluateFunding({
      transactions: [],
      accounts: [],
      holdings: [{ id: "g", kind: "gold", quantity: 1, costBasis: 20_000_000, costBasisMinor: 200_000_000, currency: "IRT", at: 1 }],
      obligations: collectObligations({
        commitments: [commitment({ amountMinor: 1000 })], scheduledPayments: [], recurringRules: [], debts: [],
      }),
      currency: "IRT",
    });
    assert.equal(funding.availableMinor, BigInt(0));
    assert.equal(funding.incomplete, true);
    assert.equal(funding.state, "warning");
  });

  it("warns when bank balances are outdated", () => {
    const old = Date.now() - 20 * 24 * 60 * 60 * 1000;
    const funding = evaluateFunding({
      transactions: [cashTx(5000, old)],
      accounts: [],
      holdings: [],
      obligations: [],
      currency: "IRT",
    });
    assert.equal(funding.outdated, true);
    assert.equal(funding.state, "warning");
  });

  it("prevents settling the same commitment twice", () => {
    const paid = settleCommitment(commitment(), "tx-1", 10);
    assert.equal(paid.status, "paid");
    assert.equal(paid.transactionId, "tx-1");
    assert.equal(canSettle(paid), false);
    assert.equal(settleCommitment(paid, "tx-1", 11).transactionId, "tx-1");
  });

  it("includes the shortfall in a three-day reminder", () => {
    const rent = commitment({ dueAt: Date.now() + 3 * 24 * 60 * 60 * 1000 });
    const funding = evaluateFunding({
      transactions: [cashTx(10)],
      accounts: [],
      holdings: [],
      obligations: collectObligations({ commitments: [rent], scheduledPayments: [], recurringRules: [], debts: [] }),
      currency: "IRT",
    });
    const reminders = dueReminders({ commitments: [rent], funding, locale: "fa" });
    assert.ok(reminders.some((item) => item.daysBefore === 3 && item.fa.includes("کسری موجودی") && item.fa.includes("Rent")));
  });

  it("keeps overdue pending commitments in the funding walk", () => {
    const overdue = commitment({ dueAt: Date.now() - 3 * 24 * 60 * 60 * 1000, amountMinor: 4000 });
    const obligations = collectObligations({
      commitments: [overdue], scheduledPayments: [], recurringRules: [], debts: [],
    });
    assert.equal(obligations.length, 1);
    assert.equal(obligations[0].amountMinor, 4000);
  });

  it("shows paid and unpaid commitments on the monthly calendar", () => {
    const days = monthDays("2026-12-19", "en");
    const paid = settleCommitment(commitment({
      dueAt: new Date(2026, 11, 5, 12).getTime(),
    }), "tx-paid", 10);
    const pending = commitment({
      id: "c2", title: "Bill", type: "bill", dueAt: new Date(2026, 11, 22, 12).getTime(),
    });
    const items = collectCalendarObligations({
      commitments: [paid, pending], scheduledPayments: [], recurringRules: [], debts: [], days,
    });
    assert.equal(items.some((item) => item.sourceId === "c1" && (item.status === "paid" || item.status === "received")), true);
    assert.equal(items.some((item) => item.sourceId === "c2" && item.status === "pending"), true);
  });
});

describe("plus expansion insights and assets", () => {
  it("labels forecasts as estimates and keeps recorded spend separate", () => {
    const today = "2026-12-19";
    const at = new Date(2026, 11, 10, 12).getTime();
    const forecast = spendingForecast({
      transactions: [{
        id: "e", kind: "expense", amount: 100, amountMinor: 1000, originalCurrency: "IRT", source: "manual",
        at, title: "food", note: "", category: "food", bank: "", balance: null,
      }],
      obligations: [],
      locale: "en",
      currency: "IRT",
      today,
    });
    assert.equal(forecast.recordedMinor, BigInt(1000));
    assert.ok(forecast.projectedMinor >= forecast.recordedMinor);
  });

  it("does not change records when simulating a purchase", () => {
    const funding = evaluateFunding({
      transactions: [cashTx(2000)], accounts: [], holdings: [], obligations: [], currency: "IRT",
    });
    const spend = availableToSpend({
      funding, transactions: [], goals: [], goalEvents: [], locale: "en", today: "2026-12-19",
    });
    const before = spend.allowanceMinor;
    const sim = simulatePurchase({ amountMinor: BigInt(1000), spend, funding });
    assert.equal(spend.allowanceMinor, before);
    assert.equal(sim.availableAfterMinor, funding.availableMinor - BigInt(1000));
  });

  it("computes average-cost partial sales", () => {
    const position = positionFromLots([
      { id: "p", holdingId: "h", kind: "purchase", quantity: 4, unitPrice: 10, fee: 0, feeMinor: 0, currency: "USD", at: 1 },
      { id: "s", holdingId: "h", kind: saleKind(), quantity: 1, unitPrice: 12, fee: 0, feeMinor: 0, currency: "USD", at: 2 },
    ], "USD");
    assert.equal(position.quantity, 3);
    assert.ok(position.realizedMinor > BigInt(0));
  });

  it("keeps cash holdings out of the advanced allocation when prices are missing for gold", () => {
    const overview = advancedPortfolio({
      holdings: [
        { id: "c", kind: "cash", quantity: 100, costBasis: 100, costBasisMinor: 1000, currency: "IRT", at: 1 },
        { id: "g", kind: "gold", quantity: 1, costBasis: 50, costBasisMinor: 500, currency: "IRT", at: 1 },
      ],
      lots: [],
      valuations: [],
      prices: null,
      currency: "IRT",
    });
    assert.equal(overview.totalValueMinor, null);
    assert.equal(overview.missingHistory, true);
  });
});

function saleKind(): "sale" {
  return "sale";
}
