import { categoryAllocations } from "./splits";
import type { CategoryId, Currency, Transaction } from "./types";

export const currencies = ["IRT", "IRR", "USD", "EUR"] as const satisfies readonly Currency[];

export const isIranianCurrency = (currency: Currency) => currency === "IRT" || currency === "IRR";

const precision = { IRR: 0, IRT: 1, USD: 2, EUR: 2 } satisfies Record<Currency, number>;

export function currencyFractionDigits(currency: Currency): number {
  return precision[currency];
}

/** Parse the decimal representation, avoiding multiplication of binary fractions. */
export function moneyToMinor(value: number, currency: Currency): number | null {
  if (!Number.isFinite(value)) return null;
  const [whole, fraction = ""] = String(value).split(".");
  if (!/^-?\d+$/.test(whole) || !/^\d*$/.test(fraction) || fraction.length > precision[currency]) {
    return null;
  }
  const minor = Number(whole + fraction.padEnd(precision[currency], "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

export function minorToMoney(minor: number | bigint, currency: Currency): number {
  return Number(minor) / 10 ** precision[currency];
}

export function convertMoney(value: number, from: Currency, to: Currency): number | null {
  if (from !== to && !(isIranianCurrency(from) && isIranianCurrency(to))) return null;
  const minor = moneyToMinor(value, from);
  return minor === null ? null : minorToMoney(minor, to);
}

export function transactionCurrency(tx: Transaction, legacyCurrency: Currency = "IRT"): Currency {
  return tx.originalCurrency ?? legacyCurrency;
}

/** Preference controls presentation of Iranian money without translating foreign values. */
export function reportCurrency(original: Currency, display?: Currency): Currency {
  if (!display || !isIranianCurrency(original)) return original;
  return isIranianCurrency(display) ? display : "IRT";
}

export function transactionMinor(tx: Transaction, legacyCurrency: Currency = "IRT"): bigint {
  const minor = tx.amountMinor ?? moneyToMinor(tx.amount, transactionCurrency(tx, legacyCurrency));
  if (minor === null || !Number.isSafeInteger(minor) || minor < 0) {
    throw new RangeError("Invalid transaction amount");
  }
  return BigInt(minor);
}

const zero = BigInt(0);

type SummaryMinor = {
  income: bigint;
  expenses: bigint;
  transfers: bigint;
  unnecessary: bigint;
  necessary: bigint;
  net: bigint;
  scenarioNet: bigint;
};

export type CurrencySummary = {
  currency: Currency;
  count: number;
  incomeCount: number;
  expenseCount: number;
  unnecessaryCount: number;
  categoryExpenses: ReadonlyMap<CategoryId, bigint>;
  minor: SummaryMinor;
} & Record<keyof SummaryMinor, number>;

export function summarizeTransactions(
  transactions: readonly Transaction[],
  displayCurrency?: Currency,
  legacyCurrency: Currency = "IRT",
): CurrencySummary[] {
  const groups = new Map<Currency, {
    count: number;
    income: bigint;
    expenses: bigint;
    transfers: bigint;
    unnecessary: bigint;
    incomeCount: number;
    expenseCount: number;
    unnecessaryCount: number;
    categoryExpenses: Map<CategoryId, bigint>;
  }>();
  for (const tx of transactions) {
    if (tx.smsBalanceOnly) continue;
    const currency = reportCurrency(transactionCurrency(tx, legacyCurrency), displayCurrency);
    const minor = transactionMinor(tx, legacyCurrency);
    const group = groups.get(currency) ?? {
      count: 0,
      income: zero,
      expenses: zero,
      transfers: zero,
      unnecessary: zero,
      incomeCount: 0,
      expenseCount: 0,
      unnecessaryCount: 0,
      categoryExpenses: new Map(),
    };
    group.count++;
    switch (tx.kind) {
      case "income":
        group.income += minor;
        group.incomeCount++;
        break;
      case "expense":
        group.expenses += minor;
        group.expenseCount++;
        for (const allocation of categoryAllocations(tx)) {
          let allocated = allocation.minor;
          const original = transactionCurrency(tx, legacyCurrency);
          if (original !== currency) {
            if (original === "IRR" && currency === "IRT") allocated /= BigInt(10);
            else if (original === "IRT" && currency === "IRR") allocated *= BigInt(10);
          }
          group.categoryExpenses.set(allocation.category, (group.categoryExpenses.get(allocation.category) ?? zero) + allocated);
        }
        if (tx.unnecessary) {
          group.unnecessary += minor;
          group.unnecessaryCount++;
        }
        break;
      case "transfer":
        group.transfers += minor;
        break;
    }
    groups.set(currency, group);
  }
  return [...groups].map(([currency, group]) => {
    const { income, expenses, transfers, unnecessary, ...counts } = group;
    const necessary = expenses - unnecessary;
    const net = income - expenses;
    const minor = { income, expenses, transfers, unnecessary, necessary, net, scenarioNet: net + unnecessary };
    return {
      currency,
      ...counts,
      minor,
      income: minorToMoney(income, currency),
      expenses: minorToMoney(expenses, currency),
      transfers: minorToMoney(transfers, currency),
      unnecessary: minorToMoney(unnecessary, currency),
      necessary: minorToMoney(necessary, currency),
      net: minorToMoney(net, currency),
      scenarioNet: minorToMoney(minor.scenarioNet, currency),
    };
  });
}

/** Only movement recorded in the ledger. Opening balances and unknown endpoints are outside this calculation. */
export function recordedAccountMovement(
  transactions: readonly Transaction[],
  accountId: string,
  displayCurrency?: Currency,
): ReadonlyMap<Currency, bigint> {
  const movement = new Map<Currency, bigint>();
  for (const tx of transactions) {
    if (tx.smsBalanceOnly) continue;
    const sign = tx.kind === "transfer"
      ? Number(tx.toAccount === accountId) - Number(tx.fromAccount === accountId)
      : tx.accountId === accountId ? (tx.kind === "income" ? 1 : -1) : 0;
    if (sign === 0) continue;
    const currency = reportCurrency(transactionCurrency(tx), displayCurrency);
    const minor = transactionMinor(tx) * BigInt(sign);
    movement.set(currency, (movement.get(currency) ?? zero) + minor);
  }
  return movement;
}
