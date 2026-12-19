import { dayKey, type DayKey } from "./dates";
import { isIranianCurrency, minorToMoney, moneyToMinor, reportCurrency, transactionCurrency, transactionMinor } from "./finance";
import type { Account, BalanceAdjustment, Currency, Transaction } from "./types";

const zero = BigInt(0);

export const LEGACY_ACCOUNT_ID = "acct_legacy";

export type AccountBalance = {
  accountId: string;
  currency: Currency;
  openingKnown: boolean;
  openingMinor: bigint;
  incomeMinor: bigint;
  expenseMinor: bigint;
  transferInMinor: bigint;
  transferOutMinor: bigint;
  adjustmentMinor: bigint;
  balanceMinor: bigint;
  balance: number;
};

function accountCurrency(account: Account, display?: Currency): Currency {
  return reportCurrency(account.currency, display);
}

function compatible(txCurrency: Currency, account: Account): boolean {
  return txCurrency === account.currency || (isIranianCurrency(txCurrency) && isIranianCurrency(account.currency));
}

function toAccountMinor(tx: Transaction, account: Account): bigint | null {
  const currency = transactionCurrency(tx);
  if (!compatible(currency, account)) return null;
  const minor = transactionMinor(tx);
  if (currency === account.currency) return minor;
  if (currency === "IRR" && account.currency === "IRT") return minor / BigInt(10);
  if (currency === "IRT" && account.currency === "IRR") return minor * BigInt(10);
  return null;
}

function endpointIds(tx: Transaction, accounts: readonly Account[]): { from?: string; to?: string } {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const byName = new Map(accounts.map((account) => [account.name, account.id]));
  const resolve = (value?: string) => {
    if (!value) return undefined;
    if (byId.has(value)) return value;
    return byName.get(value);
  };
  return { from: resolve(tx.fromAccount), to: resolve(tx.toAccount) };
}

export function accountBalance(
  account: Account,
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[] = [],
  accounts: readonly Account[] = [account],
  displayCurrency?: Currency,
): AccountBalance {
  const currency = accountCurrency(account, displayCurrency);
  const openingKnown = account.openingBalance !== null && account.openingBalance !== undefined;
  const openingMinor = openingKnown
    ? BigInt(account.openingBalanceMinor ?? moneyToMinor(account.openingBalance ?? 0, account.currency) ?? 0)
    : zero;
  let incomeMinor = zero;
  let expenseMinor = zero;
  let transferInMinor = zero;
  let transferOutMinor = zero;
  let adjustmentMinor = zero;

  for (const tx of transactions) {
    if (tx.smsBalanceOnly) continue;
    const minor = toAccountMinor(tx, account);
    if (minor === null) continue;
    if (tx.kind === "transfer") {
      const ends = endpointIds(tx, accounts);
      if (ends.to === account.id) transferInMinor += minor;
      if (ends.from === account.id) transferOutMinor += minor;
      continue;
    }
    if (tx.accountId !== account.id) continue;
    if (tx.kind === "income") incomeMinor += minor;
    if (tx.kind === "expense") expenseMinor += minor;
  }

  for (const row of adjustments) {
    if (row.accountId !== account.id) continue;
    if (row.currency !== account.currency && !(isIranianCurrency(row.currency) && isIranianCurrency(account.currency))) continue;
    const minor = BigInt(row.amountMinor ?? moneyToMinor(row.amount, row.currency) ?? 0);
    if (row.currency === account.currency) adjustmentMinor += minor;
    else if (row.currency === "IRR" && account.currency === "IRT") adjustmentMinor += minor / BigInt(10);
    else if (row.currency === "IRT" && account.currency === "IRR") adjustmentMinor += minor * BigInt(10);
  }

  const raw = openingMinor + incomeMinor - expenseMinor + transferInMinor - transferOutMinor + adjustmentMinor;
  const displayMinor = account.currency === currency
    ? raw
    : account.currency === "IRR" && currency === "IRT"
      ? raw / BigInt(10)
      : account.currency === "IRT" && currency === "IRR"
        ? raw * BigInt(10)
        : raw;
  return {
    accountId: account.id,
    currency,
    openingKnown,
    openingMinor,
    incomeMinor,
    expenseMinor,
    transferInMinor,
    transferOutMinor,
    adjustmentMinor,
    balanceMinor: displayMinor,
    balance: minorToMoney(displayMinor, currency),
  };
}

export function totalAccountBalance(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[] = [],
  displayCurrency: Currency = "IRT",
): { currency: Currency; minor: bigint; amount: number; unknownOpening: boolean }[] {
  const groups = new Map<Currency, { minor: bigint; unknownOpening: boolean }>();
  for (const account of accounts) {
    if (account.archived) continue;
    const row = accountBalance(account, transactions, adjustments, accounts, displayCurrency);
    const current = groups.get(row.currency) ?? { minor: zero, unknownOpening: false };
    current.minor += row.balanceMinor;
    current.unknownOpening ||= !row.openingKnown;
    groups.set(row.currency, current);
  }
  return [...groups].map(([currency, group]) => ({
    currency,
    minor: group.minor,
    amount: minorToMoney(group.minor, currency),
    unknownOpening: group.unknownOpening,
  }));
}

export function balanceHistory(
  account: Account,
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[],
  accounts: readonly Account[],
  days: readonly DayKey[],
): { day: DayKey; balance: number; currency: Currency }[] {
  return days.map((day) => {
    const until = transactions.filter((tx) => dayKey(new Date(tx.at)) <= day);
    const untilAdj = adjustments.filter((row) => dayKey(new Date(row.at)) <= day);
    const row = accountBalance(account, until, untilAdj, accounts);
    return { day, balance: row.balance, currency: row.currency };
  });
}

export function totalBalanceHistory(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[],
  days: readonly DayKey[],
  displayCurrency: Currency = "IRT",
): { day: DayKey; balance: number; currency: Currency }[] {
  const live = accounts.filter((account) => !account.archived);
  return days.map((day) => {
    const until = transactions.filter((tx) => dayKey(new Date(tx.at)) <= day);
    const untilAdj = adjustments.filter((row) => dayKey(new Date(row.at)) <= day);
    const totals = totalAccountBalance(live, until, untilAdj, displayCurrency);
    const row = totals.find((item) => item.currency === displayCurrency) ?? totals[0];
    return { day, balance: row?.amount ?? 0, currency: row?.currency ?? displayCurrency };
  });
}

export function reconcileAdjustment(
  account: Account,
  actual: number,
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[],
  accounts: readonly Account[],
  now = Date.now(),
): BalanceAdjustment | null {
  const current = accountBalance(account, transactions, adjustments, accounts);
  const actualMinor = moneyToMinor(actual, account.currency);
  if (actualMinor === null) return null;
  const delta = BigInt(actualMinor) - current.balanceMinor;
  if (delta === zero && current.openingKnown) return null;
  return {
    id: `adj_${now.toString(36)}`,
    accountId: account.id,
    amount: minorToMoney(delta, account.currency),
    amountMinor: Number(delta),
    currency: account.currency,
    at: now,
    note: "reconciliation",
    createdAt: now,
    updatedAt: now,
  };
}

/** Derive a known opening balance from a stated current balance and recorded movements. */
export function openingFromActual(
  account: Account,
  actual: number,
  transactions: readonly Transaction[],
  adjustments: readonly BalanceAdjustment[],
  accounts: readonly Account[],
): { openingBalance: number; openingBalanceMinor: number } | null {
  const actualMinor = moneyToMinor(actual, account.currency);
  if (actualMinor === null) return null;
  const movements = accountBalance(
    { ...account, openingBalance: 0, openingBalanceMinor: 0 },
    transactions,
    adjustments,
    accounts,
  );
  const openingMinor = BigInt(actualMinor) - movements.balanceMinor;
  return {
    openingBalance: minorToMoney(openingMinor, account.currency),
    openingBalanceMinor: Number(openingMinor),
  };
}
