import type { CategoryId, Currency, Transaction, TransactionSplit } from "./types";

const precision = { IRR: 0, IRT: 1, USD: 2, EUR: 2 } as const;

function currencyOf(tx: Transaction): Currency {
  return tx.originalCurrency ?? "IRT";
}

function toMinor(value: number, currency: Currency): number | null {
  if (!Number.isFinite(value)) return null;
  const [whole, fraction = ""] = String(value).split(".");
  if (!/^-?\d+$/.test(whole) || !/^\d*$/.test(fraction) || fraction.length > precision[currency]) return null;
  const minor = Number(whole + fraction.padEnd(precision[currency], "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

function fromMinor(minor: number, currency: Currency): number {
  return minor / 10 ** precision[currency];
}

export function splitMinor(split: TransactionSplit, tx: Transaction): bigint {
  const currency = currencyOf(tx);
  const minor = split.amountMinor ?? toMinor(split.amount, currency);
  if (minor === null || !Number.isSafeInteger(minor) || minor <= 0) throw new RangeError("Invalid split amount");
  return BigInt(minor);
}

function txMinor(tx: Transaction): bigint {
  const currency = currencyOf(tx);
  const minor = tx.amountMinor ?? toMinor(tx.amount, currency);
  if (minor === null || !Number.isSafeInteger(minor) || minor < 0) throw new RangeError("Invalid transaction amount");
  return BigInt(minor);
}

export function validateSplits(tx: Transaction): TransactionSplit[] | undefined {
  if (!tx.splits?.length) return undefined;
  if (tx.kind !== "expense") throw new RangeError("Only expenses can be split");
  const currency = currencyOf(tx);
  const total = txMinor(tx);
  let sum = BigInt(0);
  const splits = tx.splits.map((split) => {
    if (!split.category) throw new RangeError("Unknown split category");
    const minor = splitMinor(split, tx);
    sum += minor;
    return {
      category: split.category,
      amount: fromMinor(Number(minor), currency),
      amountMinor: Number(minor),
      note: split.note?.trim() || undefined,
    };
  });
  if (sum !== total) throw new RangeError("Split amounts must equal the transaction");
  return splits;
}

export function categoryAllocations(tx: Transaction): { category: CategoryId; minor: bigint }[] {
  if (tx.kind !== "expense" || tx.smsBalanceOnly) return [];
  if (tx.splits?.length) return tx.splits.map((split) => ({ category: split.category, minor: splitMinor(split, tx) }));
  return [{ category: tx.category, minor: txMinor(tx) }];
}
