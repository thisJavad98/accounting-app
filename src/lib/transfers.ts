import { moneyToMinor, transactionCurrency } from "./finance";
import type { Account, Currency, Transaction } from "./types";

export type TransferDraft = {
  fromAccount: string;
  toAccount: string;
  amount: number;
  currency: Currency;
  at: number;
  title: string;
  note?: string;
  fee?: number;
  reference?: string;
};

export function validateTransferDraft(draft: TransferDraft, accounts: readonly Account[]): string | null {
  if (!draft.fromAccount || !draft.toAccount) return "missing-account";
  if (draft.fromAccount === draft.toAccount) return "same-account";
  if (!accounts.some((account) => account.id === draft.fromAccount) || !accounts.some((account) => account.id === draft.toAccount)) {
    return "unknown-account";
  }
  if (!(draft.amount > 0) || moneyToMinor(draft.amount, draft.currency) === null) return "amount";
  if (draft.fee !== undefined && (draft.fee < 0 || moneyToMinor(draft.fee, draft.currency) === null)) return "fee";
  return null;
}

export function buildTransferRecords(draft: TransferDraft, now = Date.now()): Transaction[] {
  const transferId = `tr_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const transfer: Transaction = {
    id: transferId,
    kind: "transfer",
    amount: draft.amount,
    originalCurrency: draft.currency,
    at: draft.at,
    title: draft.title,
    note: draft.note ?? "",
    category: "transfer",
    bank: "",
    balance: null,
    source: "manual",
    fromAccount: draft.fromAccount,
    toAccount: draft.toAccount,
    accountId: draft.fromAccount,
    transferId,
    reference: draft.reference,
    createdAt: now,
    updatedAt: now,
  };
  if (!draft.fee) return [transfer];
  const fee: Transaction = {
    id: `${transferId}_fee`,
    kind: "expense",
    amount: draft.fee,
    originalCurrency: draft.currency,
    at: draft.at,
    title: draft.title ? `${draft.title} · fee` : "Transfer fee",
    note: draft.note ?? "",
    category: "bills",
    bank: "",
    balance: null,
    source: "manual",
    accountId: draft.fromAccount,
    transferId,
    transferFee: true,
    createdAt: now,
    updatedAt: now,
  };
  return [transfer, fee];
}

export function linkedTransferRecords(transactions: readonly Transaction[], tx: Transaction): Transaction[] {
  if (!tx.transferId) return [tx];
  return transactions.filter((row) => row.transferId === tx.transferId);
}

export function transferCurrency(tx: Transaction, fallback: Currency): Currency {
  return transactionCurrency(tx, fallback);
}
