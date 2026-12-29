import { displayMinor, minorToMoney, moneyToMinor, reportCurrency, transactionCurrency, transactionMinor } from "./finance";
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
  adjusted?: boolean;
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

/** Inventory row that a reported balance belongs to. One identified bank keeps a single latest balance. */
export function reportedBalanceKey(tx: Transaction): string | null {
  if (tx.balance === null) return null;
  return inventoryKey(tx, tx.balanceCurrency ?? transactionCurrency(tx));
}

export function inventoryKey(tx: Pick<Transaction, "bank" | "accountId" | "id">, currency: Currency) {
  const bank = tx.bank.trim();
  const unit = reportCurrency(currency, "IRT");
  if (bank) return `bank:${normalizeBankKey(bank, tx.id)}:${unit}`;
  if (tx.accountId) return `account:${tx.accountId}:${unit}`;
  return `unassigned:${tx.id}`;
}

export function bankBalanceExists(transactions: readonly Transaction[], bank: string): boolean {
  const key = normalizeBankKey(bank, "");
  if (!bank.trim() || !key) return false;
  return transactions.some((tx) => tx.balance !== null && tx.bank.trim() && normalizeBankKey(tx.bank, tx.id) === key);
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

/** Keep the latest observation per identified bank, then sum every listed balance. */
export function computeBankInventories(
  transactions: readonly Transaction[],
  display: Currency = "IRT",
  accounts: readonly Account[] = [],
  irrPerUsd?: number | null,
): BankInventorySummary {
  void accounts;
  const latest = new Map<string, { item: BankInventoryItem; source: Transaction }>();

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
    const suffix = tx.smsAccountSuffix;
    const accountId = tx.accountId;
    const key = reportedBalanceKey(tx);
    if (!key) continue;
    const at = observationTime(tx);
    const previous = latest.get(key);
    if (previous && !isNewerObservation(tx, previous.source)) continue;
    latest.set(key, {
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

  // Reports remain immutable. Recompute from the latest report so edits, deletes,
  // backdated expenses and later SMS statements cannot double-count a debit.
  const deductions = new Map<string, bigint>();
  for (const tx of transactions) {
    if (tx.source !== "voice" || tx.kind !== "expense" || tx.balance !== null || (!tx.bank && !tx.accountId)) continue;
    const key = inventoryKey(tx, transactionCurrency(tx));
    const row = latest.get(key);
    if (!row || tx.at <= row.item.at) continue;
    deductions.set(key, (deductions.get(key) ?? BigInt(0)) + transactionMinor(tx));
  }
  for (const [key, debit] of deductions) {
    const { item, source } = latest.get(key)!;
    const original = source.balanceCurrency ?? transactionCurrency(source);
    const reported = source.balanceMinor ?? moneyToMinor(source.balance!, original)!;
    item.balanceMinor = displayMinor(BigInt(reported) - debit, original, display, irrPerUsd).minor;
    item.balance = minorToMoney(item.balanceMinor, item.currency);
    item.adjusted = true;
  }

  const totals = new Map<Currency, bigint>();
  for (const { item } of latest.values()) {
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
