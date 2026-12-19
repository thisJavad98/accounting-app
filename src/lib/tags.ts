import { normalizeSearchText } from "./transaction-query";
import type { Tag, Transaction } from "./types";

export function normalizeTagName(name: string): string {
  return normalizeSearchText(name);
}

export function findDuplicateTag(tags: readonly Tag[], name: string, ignoreId?: string): Tag | undefined {
  const key = normalizeTagName(name);
  return tags.find((tag) => tag.id !== ignoreId && normalizeTagName(tag.name) === key);
}

export function tagSpend(
  transactions: readonly Transaction[],
  tagId: string,
): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const tx of transactions) {
    if (tx.kind !== "expense" || tx.smsBalanceOnly || !tx.tags?.includes(tagId)) continue;
    const currency = tx.originalCurrency ?? "IRT";
    totals.set(currency, (totals.get(currency) ?? BigInt(0)) + BigInt(tx.amountMinor ?? 0));
  }
  return totals;
}

export const DEFAULT_TAGS: { name: string; color: string }[] = [
  { name: "ضروری", color: "#079455" },
  { name: "غیرضروری", color: "#b42318" },
  { name: "سفر", color: "#c8440f" },
  { name: "کاری", color: "#175cd3" },
  { name: "خانوادگی", color: "#7a5af8" },
  { name: "خرید آنلاین", color: "#0e7090" },
];
