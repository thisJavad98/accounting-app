import type { Currency, Locale } from "./types";
import { currencyFractionDigits, moneyToMinor } from "./finance";

export function timestampNow(): number {
  return Date.now();
}

export function toLatinDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function isIntegerCurrency(currency: Currency): boolean {
  return currency === "IRR";
}

export function moneyFractionDigits(currency: Currency): number {
  return currencyFractionDigits(currency);
}

/** Converts a Jalali (Persian) date to Gregorian [year, month, day]. */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    days--;
    gy += 100 * Math.floor(days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gd > monthDays[gm]) gd -= monthDays[gm++];
  return [gy, gm + 1, gd];
}

export function toPersianDigits(text: string): string {
  return text.replace(/\d/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}

/** Groups digits while preserving malformed or too-precise input for validation. */
export function formatAmountInput(text: string, locale: Locale, maxFractionDigits = 2): string {
  const latin = toLatinDigits(text).replace(/٫/g, ".").replace(/[,٬ \u00a0\u202f]/g, "");
  if (!/^\d*(?:\.\d*)?$/.test(latin)) return text;
  const [whole, fraction] = latin.split(".");
  if (fraction?.replace(/0+$/, "").length > maxFractionDigits) return text;
  const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const out = fraction !== undefined && maxFractionDigits > 0
    ? `${grouped}.${fraction.slice(0, maxFractionDigits)}`
    : grouped;
  return locale === "fa" ? toPersianDigits(out) : out;
}

/** Formats a gold weight with exactly 3 decimal places. */
export function formatGramsValue(value: number, locale: Locale): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  const fixed = (Math.round(value * 1000) / 1000).toFixed(3);
  return formatAmountInput(fixed, locale, 3);
}

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormatter(locale: Locale, maxFractionDigits: number): Intl.NumberFormat {
  const key = `${locale}:${maxFractionDigits}`;
  let formatter = numberFormats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US", {
      maximumFractionDigits: maxFractionDigits,
      minimumFractionDigits: 0,
    });
    numberFormats.set(key, formatter);
  }
  return formatter;
}

export function formatNumber(value: number, locale: Locale, maxFractionDigits = 2): string {
  return numberFormatter(locale, maxFractionDigits).format(value);
}

export function formatMoney(value: number, locale: Locale, currency: Currency): string {
  return formatNumber(value, locale, moneyFractionDigits(currency));
}

export function formatMinorMoney(value: bigint, locale: Locale, currency: Currency): string {
  const digits = currencyFractionDigits(currency);
  const wholeFormat = numberFormatter(locale, 0);
  if (digits === 0) return wholeFormat.format(value);
  const scale = BigInt(10 ** digits);
  const absolute = value < 0 ? -value : value;
  const whole = absolute / scale;
  const prefix = wholeFormat.format(value < 0 ? (whole === BigInt(0) ? -0 : -whole) : whole);
  const fraction = String(absolute % scale).padStart(digits, "0").replace(/0+$/, "");
  const suffix = locale === "fa" ? `٫${toPersianDigits(fraction)}` : `.${fraction}`;
  return fraction ? prefix + suffix : prefix;
}

export function formatMoneyInput(text: string, locale: Locale, currency: Currency): string {
  return formatAmountInput(text, locale, moneyFractionDigits(currency));
}

/** Parses a typed nonnegative decimal with valid digit grouping. */
function decimalInput(text: string): string | null {
  const value = toLatinDigits(text.trim()).replace(/٫/g, ".");
  if (!/^(?:\d+|\d{1,3}(?:[,٬ \u00a0\u202f]\d{3})+)(?:\.\d*)?$/.test(value)) return null;
  return value.replace(/[,٬ \u00a0\u202f]/g, "");
}

export function parseAmount(text: string): number {
  const clean = decimalInput(text);
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Parses nonnegative decimal input with exact currency precision and valid digit grouping. */
export function parseAmountInput(text: string, currency: Currency): number | null {
  const clean = decimalInput(text);
  if (clean === null) return null;
  const [whole, fraction = ""] = clean.split(".");
  const digits = currencyFractionDigits(currency);
  if (fraction.replace(/0+$/, "").length > digits) return null;
  const minor = Number(`${whole}${fraction.slice(0, digits).padEnd(digits, "0")}`);
  const parsed = Number(clean);
  return Number.isSafeInteger(minor) && moneyToMinor(parsed, currency) === minor ? parsed : null;
}

export function parseMoney(text: string, currency: Currency): number {
  return parseAmountInput(text, currency) ?? 0;
}

export function newId(): string {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
