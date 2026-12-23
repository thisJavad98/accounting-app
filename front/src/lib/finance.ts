import type { CategoryId, Currency, Transaction } from "./types";

export const currencies = ["IRT", "IRR", "USD"] as const satisfies readonly Currency[];

export const isIranianCurrency = (currency: Currency) => currency === "IRT" || currency === "IRR";

const precision = { IRR: 0, IRT: 1, USD: 2, EUR: 2 } satisfies Record<Currency, number>;
const displayPrecision = { IRR: 0, IRT: 0, USD: 2, EUR: 2 } satisfies Record<Currency, number>;

export function currencyFractionDigits(currency: Currency): number {
  return precision[currency];
}

/** Rial and toman show and accept whole units. Only dollar keeps decimals. */
export function displayFractionDigits(currency: Currency): number {
  return displayPrecision[currency];
}

export function normalizeDisplayCurrency(currency: Currency): Currency {
  return currency === "EUR" ? "IRT" : currency;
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

function rateMinor(irrPerUsd?: number | null): bigint | null {
  if (irrPerUsd == null || !Number.isFinite(irrPerUsd) || irrPerUsd <= 0) return null;
  const rounded = Math.round(irrPerUsd);
  return rounded > 0 ? BigInt(rounded) : null;
}

function divRound(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < BigInt(0);
  const absolute = negative ? -numerator : numerator;
  const rounded = (absolute + denominator / BigInt(2)) / denominator;
  return negative ? -rounded : rounded;
}

/** Iranian minor units are already rial. Dollar minor units are cents. */
function toRialMinor(minor: bigint, currency: Currency, irrPerUsd?: number | null): bigint | null {
  if (currency === "IRR" || currency === "IRT") return minor;
  if (currency !== "USD") return null;
  const rate = rateMinor(irrPerUsd);
  return rate === null ? null : divRound(minor * rate, BigInt(100));
}

function fromRialMinor(rial: bigint, currency: Currency, irrPerUsd?: number | null): bigint | null {
  if (currency === "IRR" || currency === "IRT") return rial;
  if (currency !== "USD") return null;
  const rate = rateMinor(irrPerUsd);
  return rate === null ? null : divRound(rial * BigInt(100), rate);
}

export function convertMinor(
  minor: bigint,
  from: Currency,
  to: Currency,
  irrPerUsd?: number | null,
): bigint | null {
  if (from === to) return minor;
  const rial = toRialMinor(minor, from, irrPerUsd);
  return rial === null ? null : fromRialMinor(rial, to, irrPerUsd);
}

export function convertDisplayMoney(
  value: number,
  from: Currency,
  to: Currency,
  irrPerUsd?: number | null,
): number | null {
  const minor = moneyToMinor(value, from);
  if (minor === null) return null;
  const converted = convertMinor(BigInt(minor), from, to, irrPerUsd);
  return converted === null ? null : minorToMoney(converted, to);
}

/** Settings choose the unit shown across the app. Stored amounts stay in their original currency. */
export function reportCurrency(original: Currency, display?: Currency, irrPerUsd?: number | null): Currency {
  if (!display) return original;
  const target = normalizeDisplayCurrency(display);
  if (original === target) return target;
  return convertMinor(BigInt(0), original, target, irrPerUsd) === null ? original : target;
}

export function displayMinor(
  minor: bigint,
  from: Currency,
  display: Currency | undefined,
  irrPerUsd?: number | null,
): { currency: Currency; minor: bigint } {
  const currency = reportCurrency(from, display, irrPerUsd);
  if (currency === from) return { currency, minor };
  return { currency, minor: convertMinor(minor, from, currency, irrPerUsd) ?? minor };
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
  irrPerUsd?: number | null,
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
    const original = transactionCurrency(tx, legacyCurrency);
    const converted = displayMinor(transactionMinor(tx, legacyCurrency), original, displayCurrency, irrPerUsd);
    const currency = converted.currency;
    const minor = converted.minor;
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
        group.categoryExpenses.set(tx.category, (group.categoryExpenses.get(tx.category) ?? zero) + minor);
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
  irrPerUsd?: number | null,
): ReadonlyMap<Currency, bigint> {
  const movement = new Map<Currency, bigint>();
  for (const tx of transactions) {
    if (tx.smsBalanceOnly) continue;
    const sign = tx.kind === "transfer"
      ? Number(tx.toAccount === accountId) - Number(tx.fromAccount === accountId)
      : tx.accountId === accountId ? (tx.kind === "income" ? 1 : -1) : 0;
    if (sign === 0) continue;
    const converted = displayMinor(transactionMinor(tx), transactionCurrency(tx), displayCurrency, irrPerUsd);
    const minor = converted.minor * BigInt(sign);
    movement.set(converted.currency, (movement.get(converted.currency) ?? zero) + minor);
  }
  return movement;
}
