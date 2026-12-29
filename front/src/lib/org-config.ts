export type OrgPlanId = "free" | "pro" | "max";

export const ORG_PAYMENT_CARD_DISPLAY = "6219-8618-9564-3178";
export const ORG_PAYMENT_CARD_DIGITS = "6219861895643178";
export const ORG_TELEGRAM_ID = "javad_mgf";
export const ORG_TELEGRAM_URL = "https://t.me/javad_mgf";

export const ORG_PLANS: Record<OrgPlanId, { groups: number | null; priceToman: number }> = {
  free: { groups: 10, priceToman: 0 },
  pro: { groups: 200, priceToman: 199_000 },
  max: { groups: null, priceToman: 9_999_000 },
};

export function planGroupLimit(plan: OrgPlanId) {
  return ORG_PLANS[plan].groups;
}

import { formatNumber } from "./format";
import type { Locale } from "./types";

export function tomanToRial(toman: number) {
  return Math.round(toman * 10);
}

export function rialToToman(rial: number) {
  return Math.round(rial / 10);
}

export function formatToman(rial: number, locale: Locale) {
  return formatNumber(rialToToman(rial), locale, 0);
}

export function formatOrgDate(value: string | null | undefined, locale: Locale) {
  if (!value) return "";
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(time));
}

export function parseTomanInput(text: string): number | null {
  const latin = text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[,٬\s\u00a0\u202f]/g, "");
  if (!/^\d+$/.test(latin)) return null;
  const value = Number(latin);
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000_000) return null;
  return value;
}

export function rialToTomanText(rial: number) {
  return String(Math.round(rial / 10));
}
