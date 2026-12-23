import { toLatinDigits } from "../format";

export const MAX_SMS_LENGTH = 24_000;

export function normalizeSms(text: string): string {
  return toLatinDigits(text.normalize("NFKC"))
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/[−–]/g, "-");
}

/** Preserve the V1.5 fingerprint canonicalization for existing records and backups. */
export function normalizeSmsFingerprint(text: string): string {
  return toLatinDigits(text.normalize("NFKC"))
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/\u200c/g, " ")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/[−–]/g, "-").toLowerCase().replace(/٬/g, ",").replace(/\s+/gu, " ").trim();
}
