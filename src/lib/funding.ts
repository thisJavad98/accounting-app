import { dayKey } from "./dates";
import { reportCurrency } from "./finance";
import { computeBankInventories } from "./inventory";
import type { UpcomingObligation } from "./commitments";
import type { PortfolioHolding } from "./portfolio";
import type { Account, Currency, Transaction } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const STALE_AFTER = 14 * DAY;

export type FundingState = "sufficient" | "warning" | "shortfall";

export type AccountShortfall = {
  accountId: string;
  availableMinor: bigint;
  obligationsMinor: bigint;
  remainingMinor: bigint;
  shortfallMinor: bigint;
};

export type FundingSnapshot = {
  currency: Currency;
  availableMinor: bigint;
  bankMinor: bigint;
  cashMinor: bigint;
  upcomingOutMinor: bigint;
  expectedInMinor: bigint;
  remainingMinor: bigint;
  shortfallMinor: bigint;
  earliestShortfallAt: number | null;
  state: FundingState;
  incomplete: boolean;
  outdated: boolean;
  mixedCurrency: boolean;
  accountShortfalls: AccountShortfall[];
  steps: { id: string; dueAt: number; remainingMinor: bigint; shortfall: boolean }[];
};

function toDisplayMinor(amountMinor: number, currency: Currency, display: Currency): bigint | null {
  const from = reportCurrency(currency, display);
  const to = reportCurrency(display, display);
  if (from !== to && !(from === currency && to === display)) {
    if (currency !== display && !(reportCurrency(currency, display) === reportCurrency(display, display))) return null;
  }
  if (currency === display) return BigInt(amountMinor);
  if ((currency === "IRT" && display === "IRR") || (currency === "IRR" && display === "IRT")) {
    const value = currency === "IRT" ? amountMinor * 10 : Math.round(amountMinor / 10);
    return BigInt(value);
  }
  return currency === display ? BigInt(amountMinor) : null;
}

export function liquidFunds(input: {
  transactions: readonly Transaction[];
  accounts: readonly Account[];
  holdings: readonly PortfolioHolding[];
  currency: Currency;
  now?: number;
}): { availableMinor: bigint; bankMinor: bigint; cashMinor: bigint; incomplete: boolean; outdated: boolean } {
  const now = input.now ?? Date.now();
  const inventory = computeBankInventories(input.transactions, input.currency, input.accounts);
  const bankMinor = inventory.totals.get(input.currency) ?? BigInt(0);
  const cashMinor = input.holdings
    .filter((holding) => holding.kind === "cash")
    .reduce((total, holding) => {
      const currency = holding.currency ?? input.currency;
      const minor = toDisplayMinor(holding.costBasisMinor ?? 0, currency, input.currency);
      return minor === null ? total : total + minor;
    }, BigInt(0));
  const latestBankAt = inventory.items[0]?.at;
  const outdated = latestBankAt !== undefined && now - latestBankAt > STALE_AFTER;
  const incomplete = inventory.count === 0 && cashMinor === BigInt(0);
  return {
    availableMinor: bankMinor + cashMinor,
    bankMinor,
    cashMinor,
    incomplete,
    outdated,
  };
}

export function evaluateFunding(input: {
  transactions: readonly Transaction[];
  accounts: readonly Account[];
  holdings: readonly PortfolioHolding[];
  obligations: readonly UpcomingObligation[];
  currency: Currency;
  now?: number;
}): FundingSnapshot {
  const funds = liquidFunds(input);
  let mixedCurrency = false;
  const outgoing: { item: UpcomingObligation; minor: bigint }[] = [];
  let expectedInMinor = BigInt(0);
  for (const item of input.obligations) {
    const minor = toDisplayMinor(item.amountMinor, item.currency, input.currency);
    if (minor === null) {
      mixedCurrency = true;
      continue;
    }
    if (item.direction === "in") expectedInMinor += minor;
    else outgoing.push({ item, minor });
  }
  outgoing.sort((a, b) => a.item.dueAt - b.item.dueAt || a.item.id.localeCompare(b.item.id));

  let remaining = funds.availableMinor;
  let upcomingOutMinor = BigInt(0);
  let earliestShortfallAt: number | null = null;
  const steps: FundingSnapshot["steps"] = [];
  for (const row of outgoing) {
    upcomingOutMinor += row.minor;
    remaining -= row.minor;
    const shortfall = remaining < BigInt(0);
    if (shortfall && earliestShortfallAt === null) earliestShortfallAt = row.item.dueAt;
    steps.push({ id: row.item.id, dueAt: row.item.dueAt, remainingMinor: remaining, shortfall });
  }

  const accountShortfalls: AccountShortfall[] = [];
  const inventory = computeBankInventories(input.transactions, input.currency, input.accounts);
  const byAccount = new Map<string, bigint>();
  for (const item of inventory.items) {
    if (!item.accountId) continue;
    byAccount.set(item.accountId, (byAccount.get(item.accountId) ?? BigInt(0)) + item.balanceMinor);
  }
  const accountIds = new Set(outgoing.map((row) => row.item.accountId).filter((id): id is string => !!id));
  for (const accountId of accountIds) {
    const available = byAccount.get(accountId) ?? BigInt(0);
    let left = available;
    let obligationsMinor = BigInt(0);
    for (const row of outgoing.filter((entry) => entry.item.accountId === accountId)) {
      obligationsMinor += row.minor;
      left -= row.minor;
    }
    if (available > BigInt(0) && left < BigInt(0)) {
      accountShortfalls.push({
        accountId,
        availableMinor: available,
        obligationsMinor,
        remainingMinor: left,
        shortfallMinor: -left,
      });
    }
  }

  const shortfallMinor = remaining < BigInt(0) ? -remaining : BigInt(0);
  let state: FundingState = "sufficient";
  if (funds.incomplete || funds.outdated || mixedCurrency) state = "warning";
  else if (shortfallMinor > BigInt(0) || accountShortfalls.length) state = "shortfall";

  return {
    currency: input.currency,
    availableMinor: funds.availableMinor,
    bankMinor: funds.bankMinor,
    cashMinor: funds.cashMinor,
    upcomingOutMinor,
    expectedInMinor,
    remainingMinor: remaining,
    shortfallMinor,
    earliestShortfallAt,
    state,
    incomplete: funds.incomplete,
    outdated: funds.outdated,
    mixedCurrency,
    accountShortfalls,
    steps,
  };
}

export function monthObligations(obligations: readonly UpcomingObligation[], days: readonly string[]) {
  const set = new Set(days);
  return obligations.filter((item) => set.has(dayKey(new Date(item.dueAt))));
}
