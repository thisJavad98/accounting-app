import { normalizeSearchText } from "./transaction-query";
import type { CategoryRule } from "./v2-types";
import type { CategoryId, Transaction } from "./types";

export type CategorySuggestion = {
  category: CategoryId;
  confidence: number;
  source: "history" | "rule" | "similar";
  title?: string;
};

function tokens(text: string): string[] {
  return normalizeSearchText(text).split(" ").filter((part) => part.length > 1);
}

export function suggestCategory(
  title: string,
  transactions: readonly Transaction[],
  rules: readonly CategoryRule[] = [],
  bank = "",
): CategorySuggestion | null {
  const normalized = normalizeSearchText(title);
  if (!normalized) return null;

  for (const rule of rules) {
    const pattern = normalizeSearchText(rule.pattern);
    if (!pattern) continue;
    const titleHit = normalized.includes(pattern);
    const bankHit = !rule.bank || normalizeSearchText(bank) === normalizeSearchText(rule.bank);
    if (rule.match === "bank-title" && titleHit && bankHit) {
      return { category: rule.category, confidence: 0.92, source: "rule" };
    }
    if ((rule.match === "title" || rule.match === "merchant") && titleHit) {
      return { category: rule.category, confidence: 0.9, source: "rule" };
    }
  }

  const history = transactions.filter((tx) => !tx.smsBalanceOnly && tx.title.trim());
  if (history.length < 2) return null;

  const exact = history.filter((tx) => normalizeSearchText(tx.title) === normalized);
  if (exact.length) {
    const counts = new Map<CategoryId, number>();
    for (const tx of exact) counts.set(tx.category, (counts.get(tx.category) ?? 0) + 1);
    const [category, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
    return { category, confidence: Math.min(0.95, 0.55 + count * 0.1), source: "history", title: exact[0].title };
  }

  const queryTokens = tokens(title);
  if (!queryTokens.length) return null;
  let best: { category: CategoryId; score: number; title: string } | null = null;
  for (const tx of history) {
    const other = tokens(tx.title);
    const overlap = queryTokens.filter((token) => other.includes(token)).length;
    if (!overlap) continue;
    const score = overlap / Math.max(queryTokens.length, other.length);
    if (!best || score > best.score) best = { category: tx.category, score, title: tx.title };
  }
  if (!best || best.score < 0.5) return null;
  return { category: best.category, confidence: best.score, source: "similar", title: best.title };
}

export function frequentTitles(transactions: readonly Transaction[], kind: Transaction["kind"], limit = 6) {
  const counts = new Map<string, { title: string; category: CategoryId; count: number }>();
  for (const tx of transactions) {
    const title = tx.title.trim();
    if (!title || tx.kind !== kind) continue;
    const key = normalizeSearchText(title);
    const current = counts.get(key);
    if (current) current.count++;
    else counts.set(key, { title, category: tx.category, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}
