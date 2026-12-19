import { positionFromLots } from "./asset-lots";
import { valueHolding, type PortfolioHolding } from "./portfolio";
import type { LivePrices } from "./tgju";
import type { AssetLot, ValuationSnapshot } from "./v2-types";
import type { Currency } from "./types";

export type AdvancedHoldingRow = {
  holding: PortfolioHolding;
  quantity: number;
  costMinor: bigint;
  valueMinor: bigint | null;
  realizedMinor: bigint;
  unrealizedMinor: bigint | null;
  allocationPct: number | null;
  pricedAutomatically: boolean;
};

export type AdvancedPortfolio = {
  rows: AdvancedHoldingRow[];
  totalValueMinor: bigint | null;
  totalCostMinor: bigint;
  realizedMinor: bigint;
  unrealizedMinor: bigint | null;
  history: ValuationSnapshot[];
  missingHistory: boolean;
  stalePrices: boolean;
};

export function isAutomaticallyPriced(kind: PortfolioHolding["kind"]): boolean {
  return kind === "gold" || kind === "usd" || kind === "usdt" || kind === "eur" || kind === "coin";
}

export function advancedPortfolio(input: {
  holdings: readonly PortfolioHolding[];
  lots: readonly AssetLot[];
  valuations: readonly ValuationSnapshot[];
  prices: LivePrices | null;
  currency: Currency;
}): AdvancedPortfolio {
  const rows: AdvancedHoldingRow[] = input.holdings.map((holding) => {
    const lots = input.lots.filter((lot) => lot.holdingId === holding.id);
    const position = lots.length ? positionFromLots(lots, holding.currency ?? input.currency) : null;
    const valued = valueHolding(holding, input.prices, input.currency);
    const quantity = position?.quantity ?? holding.quantity;
    const costMinor = position?.costMinor ?? valued.costMinor;
    const valueMinor = valued.valueMinor;
    return {
      holding,
      quantity,
      costMinor,
      valueMinor,
      realizedMinor: position?.realizedMinor ?? BigInt(0),
      unrealizedMinor: valueMinor === null ? null : valueMinor - costMinor,
      allocationPct: null,
      pricedAutomatically: isAutomaticallyPriced(holding.kind) && valueMinor !== null,
    };
  });
  const complete = rows.every((row) => row.valueMinor !== null);
  const totalValueMinor = complete
    ? rows.reduce((total, row) => total + (row.valueMinor ?? BigInt(0)), BigInt(0))
    : null;
  if (totalValueMinor && totalValueMinor > BigInt(0)) {
    for (const row of rows) {
      row.allocationPct = row.valueMinor === null ? null : Number((row.valueMinor * BigInt(1000)) / totalValueMinor) / 10;
    }
  }
  const history = [...input.valuations].sort((a, b) => a.at - b.at);
  return {
    rows,
    totalValueMinor,
    totalCostMinor: rows.reduce((total, row) => total + row.costMinor, BigInt(0)),
    realizedMinor: rows.reduce((total, row) => total + row.realizedMinor, BigInt(0)),
    unrealizedMinor: complete
      ? rows.reduce((total, row) => total + (row.unrealizedMinor ?? BigInt(0)), BigInt(0))
      : null,
    history,
    missingHistory: history.length < 2,
    stalePrices: !!input.prices?.stale,
  };
}

export function monthlyValuationId(at: number, currency: Currency): string {
  const date = new Date(at);
  return `val:${currency}:${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
