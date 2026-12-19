import type { Currency } from "./types";

/** Default Plus prices in Iranian toman. Override with environment variables. */
export const PLUS_PRICING = {
  monthlyIrt: Number(process.env.NEXT_PUBLIC_PLUS_MONTHLY_IRT ?? process.env.PLUS_MONTHLY_IRT ?? 99_000),
  yearlyIrt: Number(process.env.NEXT_PUBLIC_PLUS_YEARLY_IRT ?? process.env.PLUS_YEARLY_IRT ?? 799_000),
  displayCurrency: "IRT" as Currency,
} as const;

/** 10 rial = 1 toman. Payment providers that settle in rial must use this conversion. */
export function tomanToRial(toman: number): number {
  return toman * 10;
}

export function rialToToman(rial: number): number {
  return rial / 10;
}

export type PlusPlanId = "monthly" | "yearly";

export function planAmountIrt(plan: PlusPlanId): number {
  return plan === "yearly" ? PLUS_PRICING.yearlyIrt : PLUS_PRICING.monthlyIrt;
}

export function planDurationMs(plan: PlusPlanId): number {
  return plan === "yearly" ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
}

export const OFFLINE_ENTITLEMENT_MS = 72 * 60 * 60 * 1000;

export type PaymentMode = "disabled" | "sandbox" | "zarinpal";

export function paymentMode(): PaymentMode {
  if (process.env.DAKHL_PLUS_SANDBOX === "1") return "sandbox";
  // Live checkout stays disabled until a contracted provider flow is verified.
  return "disabled";
}

export function plusCookieSecret(): string {
  if (process.env.DAKHL_PLUS_WEBHOOK_SECRET) return process.env.DAKHL_PLUS_WEBHOOK_SECRET;
  if (process.env.DAKHL_PLUS_SANDBOX === "1") return "dakhl-sandbox-only";
  return "";
}
