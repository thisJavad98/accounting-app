import { dayKey, fromDayKey, type DayKey } from "./dates";
import { jalaliToGregorian, toLatinDigits, toPersianDigits } from "./format";
import type { Locale } from "./types";

const persianParts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function jalaliParts(date: Date) {
  const parts = persianParts.formatToParts(date);
  return ["year", "month", "day"].map((name) => Number(parts.find((part) => part.type === name)?.value));
}

export function formatDateInput(day: DayKey, locale: Locale): string {
  if (locale === "en") return day;
  const [year, month, dayOfMonth] = jalaliParts(fromDayKey(day));
  return toPersianDigits(`${year}/${String(month).padStart(2, "0")}/${String(dayOfMonth).padStart(2, "0")}`);
}

export function parseDateInput(text: string, locale: Locale): DayKey | null {
  const parts = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(toLatinDigits(text.trim()));
  if (!parts) return null;
  const [year, month, day] = parts.slice(1).map(Number);
  if (year < 1000 || year > 9998 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const [y, m, d] = locale === "fa" ? jalaliToGregorian(year, month, day) : [year, month, day];
  const date = new Date(y, m - 1, d, 12);
  const actual = locale === "fa" ? jalaliParts(date) : [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  return actual[0] === year && actual[1] === month && actual[2] === day ? dayKey(date) : null;
}

export function startOfDay(key: DayKey): number {
  return fromDayKey(key).setHours(0, 0, 0, 0);
}

export function formatTimeInput(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function formatTimeText(value: string, locale: Locale): string {
  const latin = toLatinDigits(value).trim().replace("٫", ":");
  return locale === "fa" ? toPersianDigits(latin) : latin;
}

export function parseLocalTimestamp(dateText: string, timeText: string, locale: Locale): number | null {
  const date = parseDateInput(dateText, locale);
  const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(toLatinDigits(timeText.trim()));
  if (!date || !parts) return null;
  const time = fromDayKey(date);
  const hour = Number(parts[1]);
  const minute = Number(parts[2]);
  const timestamp = time.setHours(hour, minute, 0, 0);
  return time.getHours() === hour && time.getMinutes() === minute ? timestamp : null;
}
