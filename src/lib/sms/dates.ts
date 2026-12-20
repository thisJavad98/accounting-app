import { jalaliToGregorian } from "../format";

const JALALI_MONTHS: Record<string, number> = {
  فروردین: 1,
  اردیبهشت: 2,
  خرداد: 3,
  تیر: 4,
  مرداد: 5,
  شهریور: 6,
  مهر: 7,
  آبان: 8,
  آذر: 9,
  دی: 10,
  بهمن: 11,
  اسفند: 12,
};

/** Payment gateways can spell out the Persian month. */
const PERSIAN_NAMED_DATE = new RegExp(
  String.raw`(?<!\d)(\d{1,2})[ \t]+(${Object.keys(JALALI_MONTHS).join("|")})[ \t]+(\d{2,4})(?!\d)`,
);

// The lookarounds keep reference and card numbers such as 123456-07-19 from being read as a date.
const FULL_DATE = /(?<![\d/.\-])(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})(?!\d)/;
const SHORT_DATE_TIME = /(?<!\d)(\d{2})(\d{2})-(\d{1,2}):(\d{2})(?!\d)/;
const TIME = /(?<![\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[ \t]*(a\.?m\.?|p\.?m\.?|ق\.?ظ|ب\.?ظ)(?!\p{L}))?(?![\d:])/iu;
const jalaliDateParts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function validDate(year: number, month: number, day: number): [number, number, number] | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1200 || year > 2200) return null;
  if (year >= 1900) {
    const probe = new Date(year, month - 1, day, 12);
    return probe.getMonth() === month - 1 && probe.getDate() === day ? [year, month, day] : null;
  }
  const date = jalaliToGregorian(year, month, day);
  const parts = jalaliDateParts.formatToParts(new Date(date[0], date[1] - 1, date[2], 12));
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return value("year") === year && value("month") === month && value("day") === day ? date : null;
}

/**
 * Turns the three numbers of a written date into Gregorian [year, month, day].
 * The four-digit part locates the year. Short dates follow the existing Jalali year-first
 * convention. A Gregorian month-first date is accepted when only that ordering can be valid.
 */
function toGregorian(first: string, middle: string, last: string): [number, number, number] | null {
  const [a, b, c] = [first, middle, last].map(Number);
  const yearLast = last.length === 4 || (first.length < 4 && c > 31 && a <= 31);
  const [year, m, d] = yearLast ? [c, b, a] : [a, b, c];
  const y = year < 100 ? year + 1400 : year;
  return yearLast && y >= 1900 && m > 12 ? validDate(y, d, m) : validDate(y, m, d);
}

type ExtractedDate = {
  /** Epoch ms of the written date, or null if none was provided or validated. */
  at: number | null;
  /** Whether a calendar date, rather than only a clock time, was found. */
  stated: boolean;
  clock: string | null;
  writtenDate: string | null;
  /** The text with the date and time taken out, so they cannot be mistaken for amounts. */
  rest: string;
};

export function extractSmsDate(text: string, template: string | null): ExtractedDate {
  const dates = new Map<string, { written: string; value: [number, number, number] | null }>();
  const times = new Map<string, [number, number, number]>();
  let partialDate: string | null = null;

  function recordDate(written: string, value: () => [number, number, number] | null) {
    if (!dates.has(written) && dates.size < 3) dates.set(written, { written, value: value() });
    return " ";
  }

  function recordTime(hours: number, minutes: number, seconds: number) {
    const value: [number, number, number] = [hours, minutes, seconds];
    if (times.size < 3) times.set(value.join(":"), value);
    return " ";
  }

  const rest = text
    .replace(new RegExp(PERSIAN_NAMED_DATE.source, "g"), (written, day: string, month: string, year: string) =>
      recordDate(written, () => validDate(year.length === 2 ? Number(year) + 1400 : Number(year), JALALI_MONTHS[month], Number(day))))
    .replace(new RegExp(FULL_DATE.source, "g"), (written, first: string, middle: string, last: string) =>
      recordDate(written, () => toGregorian(first, middle, last)))
    .replace(new RegExp(SHORT_DATE_TIME.source, "g"), (_match, month: string, day: string, hours: string, minutes: string) => {
      if (template === "mellat-compact-clock") partialDate = `${month}/${day}`;
      return recordTime(Number(hours), Number(minutes), 0);
    })
    .replace(new RegExp(TIME.source, "giu"), (_match, hour: string, minute: string, second: string | undefined, period: string | undefined) => {
      let hours = Number(hour);
      if (period) hours = hours < 1 || hours > 12 ? 24 : hours % 12 + (/^[pب]/i.test(period) ? 12 : 0);
      return recordTime(hours, Number(minute), Number(second ?? 0));
    });

  const day = dates.size === 1 ? dates.values().next().value : undefined;
  const date = day?.value;
  const time = times.size === 1 ? times.values().next().value : undefined;
  const validTime = time && time[0] < 24 && time[1] < 60 && time[2] < 60 ? time : undefined;
  const clock = validTime?.slice(0, 2).map((part) => String(part).padStart(2, "0")).join(":") ?? null;
  const at = date ? new Date(date[0], date[1] - 1, date[2], ...(validTime ?? [0, 0, 0] as const)).getTime() : null;
  return { at, stated: at !== null, clock, writtenDate: day?.written ?? partialDate, rest };
}

export const hasDateSyntax = (text: string) => FULL_DATE.test(text) || PERSIAN_NAMED_DATE.test(text);
export const hasDateOrTimeSyntax = (text: string) => hasDateSyntax(text) || SHORT_DATE_TIME.test(text) || TIME.test(text);
