import { displayMinor, isIranianCurrency, minorToMoney, moneyToMinor } from "./finance";
import type { LivePrices } from "./tgju";
import type { Currency } from "./types";

export type PortfolioKind = "cash" | "gold" | "usd" | "usdt";

/**
 * User baseline: 1000 soot of 18k gold = 1 gram = live 18k gold price (Bitaarts).
 * Soot is a quantity unit (not jeweler purity).
 */
export const GOLD_SOOT_PER_GRAM = 1000;

export type PortfolioHolding = {
  id: string;
  kind: PortfolioKind;
  /** cash: amount in app currency | usd/usdt: unit count | gold: grams */
  quantity: number;
  /** Gold quantity in soot (1000 soot = 1g). Display / input unit. */
  soot?: number;
  /** Purchase cost in the currency recorded when this holding was entered. */
  costBasis: number;
  costBasisMinor?: number;
  currency?: Currency;
  /** Unit price at buy: per USD/USDT, or per gram at the holding's soot. */
  buyUnitPrice?: number;
  at: number;
  note?: string;
};

export type HoldingValuation = {
  holding: PortfolioHolding;
  currency: Currency;
  costMinor: bigint;
  valueMinor: bigint | null;
  profitMinor: bigint | null;
  profitPct: number | null;
};

export type PortfolioCurrencyTotal = {
  currency: Currency;
  costMinor: bigint;
  valueMinor: bigint;
  profitMinor: bigint;
  valuedCount: number;
  unavailableCount: number;
  profitPct: number | null;
};

export type PortfolioSummary = {
  holdings: HoldingValuation[];
  groups: PortfolioCurrencyTotal[];
  totalCost: number | null;
  totalValue: number | null;
  totalProfit: number | null;
  totalProfitPct: number | null;
};

/** Convert soot quantity → grams (1000 soot = 1g). */
export function sootToGrams(soot: number): number {
  return soot / GOLD_SOOT_PER_GRAM;
}

/** Convert grams → soot quantity. */
export function gramsToSoot(grams: number): number {
  return grams * GOLD_SOOT_PER_GRAM;
}

/** Market price of one gram of 18k gold (= 1000 soot). */
export function goldGramPrice(gold18: number): number {
  return gold18;
}

/** Multiply a decimal quantity by an integer minor-unit rate and round once at the currency boundary. */
function multiplyMinor(quantity: number, rateMinor: number): bigint {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(quantity));
  if (!match) throw new RangeError("Invalid asset quantity");
  const [, whole, fraction = "", exponent = "0"] = match;
  const numerator = BigInt(whole + fraction) * BigInt(rateMinor);
  const decimalPlaces = fraction.length - Number(exponent);
  if (decimalPlaces <= 0) return numerator * BigInt(10) ** BigInt(-decimalPlaces);
  const denominator = BigInt(10) ** BigInt(decimalPlaces);
  return (numerator + denominator / BigInt(2)) / denominator;
}

function purchaseCost(quantity: number, rate: number, currency?: Currency): number {
  // Builders also serve older portable callers whose monetary unit was implicit.
  if (!currency) return quantity * rate;
  const rateMinor = moneyToMinor(rate, currency);
  if (rateMinor === null || rateMinor <= 0 || !Number.isFinite(quantity) || quantity <= 0) return NaN;
  const costMinor = multiplyMinor(quantity, rateMinor);
  if (costMinor > Number.MAX_SAFE_INTEGER) return NaN;
  return minorToMoney(costMinor, currency);
}

export function valueHolding(
  holding: PortfolioHolding,
  prices: LivePrices | null,
  displayCurrency: Currency = "IRT",
  priceCurrency: Currency = isIranianCurrency(displayCurrency) ? displayCurrency : "IRT",
  irrPerUsd?: number | null,
): HoldingValuation {
  const original = holding.currency ?? (isIranianCurrency(displayCurrency) ? displayCurrency : "IRT");
  const stored = holding.costBasisMinor ?? moneyToMinor(holding.costBasis, original);
  if (stored === null) throw new RangeError("Invalid asset cost");
  const converted = displayMinor(BigInt(stored), original, displayCurrency, irrPerUsd);
  const currency = converted.currency;
  const costMinor = converted.minor;
  const rate = holding.kind === "gold" ? prices?.gold18 : holding.kind === "usd" ? prices?.usd : prices?.usdt;
  const compatible = priceCurrency === currency || (isIranianCurrency(priceCurrency) && isIranianCurrency(currency));
  const roundedRate = rate && rate > 0 ? roundRate(rate, priceCurrency) : null;
  const rateMinor = compatible && roundedRate !== null ? moneyToMinor(roundedRate, priceCurrency) : null;
  const priced = holding.kind === "cash" || rateMinor === null ? null : multiplyMinor(holding.quantity, rateMinor);
  const valueMinor = holding.kind === "cash"
    ? costMinor
    : priced === null ? null : displayMinor(priced, priceCurrency, currency, irrPerUsd).minor;
  const profitMinor = valueMinor === null ? null : valueMinor - costMinor;
  const profitPct = costMinor > 0 && profitMinor !== null ? (Number(profitMinor) / Number(costMinor)) * 100 : null;
  return { holding, currency, costMinor, valueMinor, profitMinor, profitPct };
}

function roundRate(rate: number, currency: Currency): number {
  const digits = currency === "USD" || currency === "EUR" ? 2 : currency === "IRT" ? 1 : 0;
  const scale = 10 ** digits;
  return Math.round(rate * scale) / scale;
}

export function summarizePortfolio(
  holdings: PortfolioHolding[],
  prices: LivePrices | null,
  displayCurrency: Currency = "IRT",
  priceCurrency?: Currency,
  irrPerUsd?: number | null,
): PortfolioSummary {
  const valued = holdings.map((holding) => valueHolding(holding, prices, displayCurrency, priceCurrency, irrPerUsd));
  const grouped = new Map<Currency, PortfolioCurrencyTotal>();
  for (const item of valued) {
    const group = grouped.get(item.currency) ?? {
      currency: item.currency,
      costMinor: BigInt(0),
      valueMinor: BigInt(0),
      profitMinor: BigInt(0),
      valuedCount: 0,
      unavailableCount: 0,
      profitPct: null,
    };
    group.costMinor += item.costMinor;
    if (item.valueMinor === null || item.profitMinor === null) {
      group.unavailableCount++;
    } else {
      group.valuedCount++;
      group.valueMinor += item.valueMinor;
      group.profitMinor += item.profitMinor;
    }
    grouped.set(item.currency, group);
  }
  const groups = [...grouped.values()];
  for (const item of groups) {
    if (item.unavailableCount === 0 && item.costMinor > 0) {
      item.profitPct = (Number(item.profitMinor) / Number(item.costMinor)) * 100;
    }
  }
  const total = groups.length === 1 ? groups[0] : null;
  const complete = total?.unavailableCount === 0;
  return {
    holdings: valued,
    groups,
    totalCost: total ? minorToMoney(total.costMinor, total.currency) : null,
    totalValue: total && complete ? minorToMoney(total.valueMinor, total.currency) : null,
    totalProfit: total && complete ? minorToMoney(total.profitMinor, total.currency) : null,
    totalProfitPct: total?.profitPct ?? null,
  };
}

/** Build a gold holding from grams + soot + optional buy-per-gram (else live). */
export function buildGoldFromGrams(input: {
  id: string;
  grams: number;
  soot: number;
  buyPerGram: number;
  at?: number;
  note?: string;
  currency?: Currency;
}): PortfolioHolding {
  return {
    id: input.id,
    kind: "gold",
    quantity: input.grams,
    soot: input.soot,
    costBasis: purchaseCost(input.grams, input.buyPerGram, input.currency),
    currency: input.currency,
    buyUnitPrice: input.buyPerGram,
    at: input.at ?? Date.now(),
    note: input.note,
  };
}

/** Convert a cash amount into gold grams using a unit price per gram. */
export function buildGoldFromAmount(input: {
  id: string;
  amount: number;
  soot: number;
  buyPerGram: number;
  at?: number;
  note?: string;
  currency?: Currency;
}): PortfolioHolding | null {
  if (input.buyPerGram <= 0 || input.amount <= 0) return null;
  const grams = input.amount / input.buyPerGram;
  return {
    ...buildGoldFromGrams({
      id: input.id,
      grams,
      soot: input.soot,
      buyPerGram: input.buyPerGram,
      at: input.at,
      note: input.note,
      currency: input.currency,
    }),
    costBasis: input.amount,
  };
}

export function buildUsdHolding(input: {
  id: string;
  usdAmount: number;
  buyRate: number;
  at?: number;
  note?: string;
  currency?: Currency;
}): PortfolioHolding {
  return {
    id: input.id,
    kind: "usd",
    quantity: input.usdAmount,
    costBasis: purchaseCost(input.usdAmount, input.buyRate, input.currency),
    currency: input.currency,
    buyUnitPrice: input.buyRate,
    at: input.at ?? Date.now(),
    note: input.note,
  };
}

export function buildUsdtHolding(input: {
  id: string;
  usdtAmount: number;
  buyRate: number;
  at?: number;
  note?: string;
  currency?: Currency;
}): PortfolioHolding {
  return {
    id: input.id,
    kind: "usdt",
    quantity: input.usdtAmount,
    costBasis: purchaseCost(input.usdtAmount, input.buyRate, input.currency),
    currency: input.currency,
    buyUnitPrice: input.buyRate,
    at: input.at ?? Date.now(),
    note: input.note,
  };
}

export function buildCashHolding(input: {
  id: string;
  amount: number;
  at?: number;
  note?: string;
  currency?: Currency;
}): PortfolioHolding {
  return {
    id: input.id,
    kind: "cash",
    quantity: input.amount,
    costBasis: input.amount,
    currency: input.currency,
    buyUnitPrice: 1,
    at: input.at ?? Date.now(),
    note: input.note,
  };
}
