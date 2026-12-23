const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC = "٠١٢٣٤٥٦٧٨٩";

export function toLatinDigits(text: string): string {
  return text.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persian = PERSIAN.indexOf(digit);
    if (persian >= 0) return String(persian);
    const arabic = ARABIC.indexOf(digit);
    return arabic >= 0 ? String(arabic) : digit;
  });
}

export function normalizePhone(input: string): string | null {
  let value = toLatinDigits(input).replace(/[^\d+]/g, "");
  if (value.startsWith("+98")) value = `0${value.slice(3)}`;
  else if (value.startsWith("0098")) value = `0${value.slice(4)}`;
  else if (value.startsWith("98") && value.length === 12) value = `0${value.slice(2)}`;
  if (!/^09\d{9}$/.test(value)) return null;
  return value;
}

export function normalizeNickname(input: string): string | null {
  const value = input.trim().replace(/\s+/g, " ");
  if (value.length < 2 || value.length > 32) return null;
  return value;
}

export function normalizePassword(input: string): string | null {
  if (input.length < 6 || input.length > 72) return null;
  return input;
}

export function normalizeCardNumber(input: string): string | null {
  const digits = toLatinDigits(input).replace(/\D/g, "");
  if (!digits) return null;
  if (!/^\d{16}$/.test(digits)) return null;
  return digits;
}
