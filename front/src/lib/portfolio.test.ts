import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GOLD_SOOT_PER_GRAM,
  buildCashHolding,
  buildGoldFromAmount,
  buildGoldFromGrams,
  buildUsdHolding,
  buildUsdtHolding,
  goldGramPrice,
  sootToGrams,
  summarizePortfolio,
} from "./portfolio";
import type { LivePrices } from "./tgju";

const prices: LivePrices = {
  usd: 300_000,
  usdt: 271_000,
  gold18: 20_000_000,
  usdItem: {
    value: 300_000,
    change: 0,
    changePct: 0,
    direction: "flat",
    updatedAt: null,
  },
  usdtItem: {
    value: 271_000,
    change: 0,
    changePct: 0,
    direction: "flat",
    updatedAt: null,
  },
  gold18Item: {
    value: 20_000_000,
    change: 0,
    changePct: 0,
    direction: "flat",
    updatedAt: null,
  },
  ticker: [
    {
      id: "gold18",
      item: {
        value: 20_000_000,
        change: 0,
        changePct: 0,
        direction: "flat",
        updatedAt: null,
      },
      format: "app",
    },
    {
      id: "usd",
      item: {
        value: 300_000,
        change: 0,
        changePct: 0,
        direction: "flat",
        updatedAt: null,
      },
      format: "app",
    },
    {
      id: "usdt",
      item: {
        value: 271_000,
        change: 0,
        changePct: 0,
        direction: "flat",
        updatedAt: null,
      },
      format: "app",
    },
  ],
  usdUpdatedAt: null,
  usdtUpdatedAt: null,
  goldUpdatedAt: null,
  fetchedAt: Date.now(),
};

describe("portfolio valuation", () => {
  it("keeps cash P/L at zero", () => {
    const holding = buildCashHolding({ id: "c1", amount: 5_000_000 });
    const summary = summarizePortfolio([holding], prices);
    assert.equal(summary.totalValue, 5_000_000);
    assert.equal(summary.totalProfit, 0);
  });

  it("values USD against live rate and buy basis", () => {
    const holding = buildUsdHolding({ id: "u1", usdAmount: 20, buyRate: 200_000 });
    const summary = summarizePortfolio([holding], prices);
    assert.equal(holding.costBasis, 4_000_000);
    assert.equal(summary.totalValue, 6_000_000);
    assert.equal(summary.totalProfit, 2_000_000);
    assert.equal(summary.totalProfitPct, 50);
  });

  it("values USDT (Tether) against live TGJU rate and buy basis", () => {
    const holding = buildUsdtHolding({ id: "t1", usdtAmount: 10, buyRate: 250_000 });
    const summary = summarizePortfolio([holding], prices);
    assert.equal(holding.costBasis, 2_500_000);
    assert.equal(summary.totalValue, 2_710_000);
    assert.equal(summary.totalProfit, 210_000);
  });

  it("treats 1000 soot as 1g at the TGJU 18k quote", () => {
    assert.equal(sootToGrams(GOLD_SOOT_PER_GRAM), 1);
    assert.equal(sootToGrams(2500), 2.5);
    assert.equal(goldGramPrice(prices.gold18), prices.gold18);

    const holding = buildGoldFromGrams({
      id: "g1",
      grams: sootToGrams(2000),
      soot: 2000,
      buyPerGram: 18_000_000,
    });
    const summary = summarizePortfolio([holding], prices);
    assert.equal(holding.quantity, 2);
    assert.equal(summary.totalValue, 40_000_000);
    assert.equal(summary.totalProfit, 4_000_000);
  });

  it("converts gold cash amount into grams", () => {
    const holding = buildGoldFromAmount({
      id: "g2",
      amount: 25_000_000,
      soot: GOLD_SOOT_PER_GRAM,
      buyPerGram: 25_000_000,
    });
    assert.ok(holding);
    assert.equal(holding!.quantity, 1);
    assert.equal(holding!.costBasis, 25_000_000);
  });
});

describe("portfolio currencies and missing prices", () => {
  it("preserves cash and asset costs when the display currency changes", () => {
    const cash = buildCashHolding({ id: "cash", amount: 111.1, currency: "IRT" });
    const asset = buildUsdHolding({ id: "asset", usdAmount: 1.25, buyRate: 999.1, currency: "IRT" });
    assert.equal(asset.costBasis, 1248.9);
    const summary = summarizePortfolio([cash, asset], null, "IRR");
    assert.equal(summary.groups[0].currency, "IRR");
    assert.equal(summary.holdings[0].valueMinor, BigInt(1111));
    assert.equal(summary.holdings[1].costMinor, BigInt(12489));
    assert.equal(summary.holdings[1].valueMinor, null);
    assert.equal(summary.totalValue, null);
    assert.equal(summary.totalProfit, null);
  });

  it("does not apply an Iranian market quote to a foreign-denominated holding", () => {
    const euroGold = buildGoldFromGrams({ id: "gold", grams: 1, soot: 1000, buyPerGram: 61.29, currency: "EUR" });
    const cash = buildCashHolding({ id: "cash", amount: 1.1, currency: "IRT" });
    const summary = summarizePortfolio([euroGold, cash], prices, "EUR", "IRT");
    assert.equal(summary.groups.length, 2);
    assert.equal(summary.holdings[0].currency, "EUR");
    assert.equal(summary.holdings[0].valueMinor, null);
    assert.equal(summary.holdings[0].profitPct, null);
    assert.equal(summary.totalCost, null);
  });
});
