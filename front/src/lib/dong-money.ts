import { convertMinor } from "./finance";
import { localizeDigits, parseAmount, toLatinDigits } from "./format";
import type { Currency, Locale } from "./types";

export function displayAmountToRial(text: string, currency: Currency, irrPerUsd: number | null): number {
  const value = parseAmount(text);
  if (!(value > 0)) return 0;
  if (currency === "IRR") return Math.round(value);
  if (currency === "IRT") return Math.round(value * 10);
  if (currency === "USD") {
    if (!irrPerUsd) return 0;
    const converted = convertMinor(BigInt(Math.round(value * 100)), "USD", "IRR", irrPerUsd);
    return converted === null ? 0 : Number(converted);
  }
  return 0;
}

export function rialToDisplayInput(rial: number, currency: Currency, irrPerUsd: number | null): string {
  if (currency === "IRR") return String(rial);
  if (currency === "IRT") return String(rial / 10);
  if (currency === "USD" && irrPerUsd) {
    const cents = convertMinor(BigInt(rial), "IRR", "USD", irrPerUsd);
    return cents === null ? "" : String(Number(cents) / 100);
  }
  return String(rial);
}

export function formatPhoneDisplay(phone: string, locale: Locale): string {
  const digits = toLatinDigits(phone).replace(/\D/g, "");
  const grouped = digits.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3");
  return localizeDigits(grouped, locale);
}

export function formatCardDisplay(card: string, locale: Locale): string {
  const digits = toLatinDigits(card).replace(/\D/g, "");
  return localizeDigits(digits.replace(/(\d{4})(?=\d)/g, "$1-"), locale);
}

export function formatCardInput(card: string, locale: Locale): string {
  return formatCardDisplay(digitsOnly(card).slice(0, 16), locale);
}

export function digitsOnly(text: string): string {
  return toLatinDigits(text).replace(/\D/g, "");
}

export function safeAppPath(value: string | null | undefined, fallback = "/app/dong"): string {
  if (!value || !value.startsWith("/app/") || value.startsWith("//")) return fallback;
  return value;
}
