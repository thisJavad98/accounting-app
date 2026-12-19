import { isKnownCategory } from "./categories";
import { normalizeSearchText } from "./transaction-query";
import type { CategoryId, CategoryMemory, CustomCategory, Transaction } from "./types";

export type CategorySuggestion = {
  category: CategoryId;
  confidence: "high" | "medium" | "low";
  reason: "history" | "rule" | "sms";
};

const RULES: { category: CategoryId; pattern: RegExp }[] = [
  { category: "transport", pattern: /اسنپ|تپسی|تاکسی|مترو|بنزین|snapp|tapsi|uber|taxi/ },
  { category: "grocery", pattern: /سوپرمارکت|هایپر|میوه|نانوایی|supermarket|grocery/ },
  { category: "health", pattern: /داروخانه|دکتر|بیمارستان|درمان|pharmacy|clinic/ },
  { category: "food", pattern: /رستوران|کافه|فست.?فود|restaurant|cafe/ },
  { category: "salary", pattern: /حقوق|دستمزد|salary|payroll/ },
  { category: "bills", pattern: /قبض|شارژ|اینترنت|همراه|bill|top.?up/ },
  { category: "shopping", pattern: /دیجی.?کالا|خرید آنلاین|فروشگاه|digikala/ },
  { category: "home", pattern: /اجاره|شارژ ساختمان|لوازم خانگی|rent/ },
];

export function memoryKey(text: string): string {
  return normalizeSearchText(text).slice(0, 80);
}

export function suggestCategory(input: {
  title?: string;
  note?: string;
  smsText?: string;
  kind?: Transaction["kind"];
  history: readonly Transaction[];
  memory: readonly CategoryMemory[];
  customs: CustomCategory[];
}): CategorySuggestion | null {
  const haystack = memoryKey([input.title, input.note, input.smsText].filter(Boolean).join(" "));
  if (!haystack) return null;

  const remembered = [...input.memory]
    .filter((row) => row.key && haystack.includes(row.key) && isKnownCategory(row.category, input.customs))
    .sort((a, b) => b.count - a.count || b.updatedAt - a.updatedAt)[0];
  if (remembered) return { category: remembered.category, confidence: remembered.count >= 3 ? "high" : "medium", reason: "history" };

  const historical = input.history
    .filter((tx) => memoryKey(tx.title) && haystack.includes(memoryKey(tx.title)) && isKnownCategory(tx.category, input.customs))
    .at(-1);
  if (historical) return { category: historical.category, confidence: "medium", reason: "history" };

  for (const rule of RULES) {
    if (rule.pattern.test(haystack) && isKnownCategory(rule.category, input.customs)) {
      if (input.kind === "income" && rule.category !== "salary") continue;
      return { category: rule.category, confidence: "medium", reason: input.smsText ? "sms" : "rule" };
    }
  }
  return null;
}

export function rememberCategory(memory: readonly CategoryMemory[], text: string, category: CategoryId, now = Date.now()): CategoryMemory {
  const key = memoryKey(text);
  const existing = memory.find((row) => row.key === key);
  if (existing) return { ...existing, category, count: existing.category === category ? existing.count + 1 : 1, updatedAt: now };
  return { id: `mem_${now.toString(36)}`, key, category, count: 1, updatedAt: now };
}
