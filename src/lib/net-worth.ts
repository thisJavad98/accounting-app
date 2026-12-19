import { totalAccountBalance } from "./ledger";
import { minorToMoney } from "./finance";
import type { PortfolioHolding } from "./portfolio";
import type { LivePrices } from "./tgju";
import { summarizePortfolio } from "./portfolio";
import type { Account, BalanceAdjustment, Currency, Transaction } from "./types";

export type NetWorthSnapshot = {
  currency: Currency;
  accounts: number;
  assets: number | null;
  liabilities: number;
  netWorth: number | null;
  estimated: boolean;
  stalePrices: boolean;
  label: "net-worth" | "recorded-assets";
};

export function netWorthSnapshot(input: {
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  adjustments: readonly BalanceAdjustment[];
  holdings: readonly PortfolioHolding[];
  prices: LivePrices | null;
  currency: Currency;
  pricesStale?: boolean;
}): NetWorthSnapshot {
  const accountTotals = totalAccountBalance(input.accounts, input.transactions, input.adjustments, input.currency);
  const accountMinor = accountTotals.find((row) => row.currency === input.currency)?.minor ?? BigInt(0);
  const accounts = minorToMoney(accountMinor, input.currency);
  const liabilities = 0;
  if (input.holdings.length === 0) {
    return {
      currency: input.currency,
      accounts,
      assets: 0,
      liabilities,
      netWorth: accounts - liabilities,
      estimated: accountTotals.some((row) => row.unknownOpening),
      stalePrices: false,
      label: "recorded-assets",
    };
  }
  const portfolio = summarizePortfolio([...input.holdings], input.prices, input.currency);
  const assetValue = portfolio.totalValue;
  const cashHoldings = input.holdings.filter((holding) => holding.kind === "cash");
  const cashMinor = cashHoldings.reduce((sum, holding) => {
    if ((holding.currency ?? input.currency) !== input.currency) return sum;
    return sum + BigInt(holding.costBasisMinor ?? 0);
  }, BigInt(0));
  // Cash holdings are savings assets. Do not add them again on top of account cash.
  const assetsMinor = assetValue === null ? null : BigInt(Math.round(assetValue * (input.currency === "IRR" ? 1 : input.currency === "IRT" ? 10 : 100))) - cashMinor;
  const estimated = accountTotals.some((row) => row.unknownOpening) || assetValue === null || Boolean(input.pricesStale);
  const assets = assetsMinor === null ? null : minorToMoney(assetsMinor, input.currency);
  const netWorth = assets === null ? null : accounts + assets - liabilities;
  return {
    currency: input.currency,
    accounts,
    assets,
    liabilities,
    netWorth,
    estimated,
    stalePrices: Boolean(input.pricesStale),
    label: liabilities === 0 ? "recorded-assets" : "net-worth",
  };
}
