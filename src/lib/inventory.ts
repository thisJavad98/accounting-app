import { displayMinor, minorToMoney, moneyToMinor, reportCurrency, transactionCurrency } from "./finance";
import { findBank } from "./sms/banks";
import { parseBankSmsBatch } from "./sms-parser";
import type { Account, Currency, Transaction, TxKind } from "./types";

export type BankInventoryItem = {
  id: string;
  bankKey: string;
  bank: string;
  title: string;
  balance: number;
  balanceMinor: bigint;
  currency: Currency;
  accountId?: string;
  accountSuffix?: string;
  at: number;
};

export type BankInventorySummary = {
  items: BankInventoryItem[];
  totals: ReadonlyMap<Currency, bigint>;
  count: number;
};

export function normalizeBankKey(bank: string, fallbackId: string): string {
  const registered = findBank(bank);
  if (registered) return registered.id;
  const cleaned = bank
    .trim()
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/^(بانک|bank)\s+/i, "")
    .replace(/\s+(بانک|bank)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || `unknown-${fallbackId}`;
}

function matchingAccountIds(accounts: readonly Account[]) {
  const matchingAccounts = new Map<string, string | undefined>();
  for (const account of accounts) {
    if (!account.bank || !account.identifier) continue;
    const signature = `${normalizeBankKey(account.bank, account.id)}:${reportCurrency(account.currency, "IRT")}:${account.identifier}`;
    matchingAccounts.set(signature, matchingAccounts.has(signature) ? undefined : account.id);
  }
  return matchingAccounts;
}

/** Inventory row that a reported balance belongs to. Older observations of the same row stay hidden until this one is removed. */
export function reportedBalanceKey(tx: Transaction, accounts: readonly Account[] = [], matchingAccounts = matchingAccountIds(accounts)): string | null {
  if (tx.balance === null) return null;
  const original = tx.balanceCurrency ?? transactionCurrency(tx);
  const bank = tx.bank.trim();
  const unit = reportCurrency(original, "IRT");
  const group = `${normalizeBankKey(bank, tx.id)}:${unit}`;
  const suffix = tx.smsAccountSuffix;
  const sign = bank && suffix ? `${group}:${suffix}` : "";
  const accountId = tx.accountId ?? (!tx.smsImportMethod ? matchingAccounts.get(sign) : undefined);
  return accountId ? `account:${accountId}:${unit}`
    : tx.smsImportMethod ? `unassigned:${tx.id}` : sign ? `sms:${sign}` : group;
}

function observationTime(tx: Transaction) {
  return tx.smsImportMethod ? tx.at : tx.smsAt ?? tx.at;
}

function isNewerObservation(candidate: Transaction, current: Transaction) {
  const candidateAt = observationTime(candidate);
  const currentAt = observationTime(current);
  if (candidateAt !== currentAt) return candidateAt > currentAt;
  const candidateUpdated = candidate.updatedAt ?? candidateAt;
  const currentUpdated = current.updatedAt ?? currentAt;
  if (candidateUpdated !== currentUpdated) return candidateUpdated > currentUpdated;
  return candidate.id > current.id;
}

/** Keep the latest observation per identified account, falling back to one unresolved observation per bank. */
export function computeBankInventories(
  transactions: readonly Transaction[],
  display: Currency = "IRT",
  accounts: readonly Account[] = [],
  irrPerUsd?: number | null,
): BankInventorySummary {
  const latest = new Map<string, { item: BankInventoryItem; group: string; identified: boolean; source: Transaction }>();
  const knownGroups = new Set<string>();
  const matchingAccounts = matchingAccountIds(accounts);

  for (const tx of transactions) {
    if (tx.balance === null) continue;
    const original = tx.balanceCurrency ?? transactionCurrency(tx);
    const stored = tx.balanceMinor ?? moneyToMinor(tx.balance, original);
    if (stored === null || !Number.isSafeInteger(stored)) continue;
    const converted = displayMinor(BigInt(stored), original, display, irrPerUsd);
    const currency = converted.currency;
    const minor = Number(converted.minor);
    if (!Number.isSafeInteger(minor)) continue;
    const bank = tx.bank.trim();
    const unit = reportCurrency(original, "IRT");
    const group = `${normalizeBankKey(bank, tx.id)}:${unit}`;
    const suffix = tx.smsAccountSuffix;
    const sign = bank && suffix ? `${group}:${suffix}` : "";
    const accountId = tx.accountId ?? (!tx.smsImportMethod ? matchingAccounts.get(sign) : undefined);
    const key = reportedBalanceKey(tx, accounts, matchingAccounts);
    if (!key) continue;
    const identified = !!(accountId || (!tx.smsImportMethod && sign));
    if (identified) knownGroups.add(group);
    const at = observationTime(tx);
    const previous = latest.get(key);
    if (previous && !isNewerObservation(tx, previous.source)) continue;
    latest.set(key, {
      group,
      identified,
      source: tx,
      item: {
        id: tx.id,
        bankKey: key,
        bank,
        title: tx.title.trim(),
        balance: minorToMoney(minor, currency),
        balanceMinor: BigInt(minor),
        currency,
        accountId,
        accountSuffix: suffix,
        at,
      },
    });
  }

  const totals = new Map<Currency, bigint>();
  for (const { group, item, identified } of latest.values()) {
    if (!identified && (!item.bank || knownGroups.has(group) || item.bankKey.startsWith("unassigned:"))) continue;
    totals.set(item.currency, (totals.get(item.currency) ?? BigInt(0)) + item.balanceMinor);
  }

  const items = [...latest.values()].map(({ item }) => item).sort((a, b) => b.at - a.at);
  return { items, totals, count: items.length };
}

export type SmsInventoryPreviewItem = {
  bankKey: string;
  bank: string;
  title: string;
  amount: number;
  balance: number;
  currency: Currency | null;
  account: string;
  kind: TxKind | null;
  at: number | null;
};

export type SmsInventoryPreview = {
  items: SmsInventoryPreviewItem[];
  rawCount: number;
};

export function detectSmsInventoryPreview(raw: string, display: Currency, irrPerUsd?: number | null): SmsInventoryPreview {
  const balances: SmsInventoryPreviewItem[] = [];
  if (!raw.trim()) return { items: balances, rawCount: 0 };

  parseBankSmsBatch(raw).forEach(({ parsed }, idx) => {
    if (parsed.balance === null) return;
    const original = parsed.balanceCurrency;
    const currency = original ? reportCurrency(original, display, irrPerUsd) : null;
    const bank = parsed.bank.trim();
    const account = parsed.account;
    const reference = normalizeBankKey(bank, String(idx));
    balances.push({
      bankKey: `${reference}:${account}:${idx}`,
      bank,
      account,
      title: (parsed.suggestedTitle || bank).trim(),
      amount: parsed.amount,
      balance: currency && original
        ? minorToMoney(displayMinor(BigInt(moneyToMinor(parsed.balance, original) ?? 0), original, display, irrPerUsd).minor, currency)
        : parsed.balance,
      currency,
      kind: parsed.kind,
      at: parsed.at,
    });
  });

  // Preserve all messages for review. The persisted balance view selects the latest per account.
  return { items: balances, rawCount: balances.length };
}
