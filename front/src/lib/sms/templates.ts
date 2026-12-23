import type { BankDefinition } from "./banks";

/** Corroborated layouts. Full bank specifications and production samples are tracked separately. */
export function matchSmsTemplate(bank: BankDefinition | undefined, text: string) {
  for (const template of bank?.templates ?? []) {
    if (template === "mellat-compact-clock" && /(?:^|\n)\d{4}-\d{1,2}:\d{2}(?=$|\s)/.test(text)) return template;
    if (template === "tejarat-labelled" &&
      /(?:^|\n)حساب\s*[:：]/.test(text) &&
      /(?:^|\n)(?:واریز|برداشت)\s*[:：]/.test(text) &&
      /(?:^|\n)مانده\s*[:：]/.test(text)) return template;
  }
  return null;
}
