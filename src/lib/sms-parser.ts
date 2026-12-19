import { jalaliToGregorian, toLatinDigits } from "./format";
import type { CategoryId, Currency, TxKind } from "./types";

export type ParsedSms = {
  kind: TxKind | null;
  amount: number;
  currency: Currency | null;
  balanceCurrency: Currency | null;
  balanceOnly: boolean;
  ambiguousAmount: boolean;
  bank: string;
  balance: number | null;
  /** Transaction time stated in the SMS, epoch ms. Null when the SMS has no usable date. */
  at: number | null;
  /** True only when the SMS spelled out a calendar date; a bare clock time does not count. */
  dateStated: boolean;
  timeStated: boolean;
  /** Written clock time, independently of whether a date was available. */
  clock: string | null;
  holder: string;
  /** Last digits of the account or card mentioned, if any. */
  account: string;
  suggestedTitle: string;
  category: CategoryId;
};

const EXPENSE_WORDS = [
  "برداشت",
  "خرید",
  "پرداخت",
  "کسر",
  "پرید",
  "کم شد",
  "انتقال از",
  "debit",
  "debited",
  "withdraw",
  "withdrawal",
  "purchase",
  "paid",
  "spent",
  "payment",
];
const INCOME_WORDS = [
  "واریز",
  "دریافت",
  "نشست",
  "اضافه شد",
  "انتقال به حساب",
  "سود",
  "credit",
  "credited",
  "deposit",
  "deposited",
  "received",
  "refund",
  "reversal",
  "برگشت وجه",
  "استرداد",
];
const BALANCE_WORDS = [
  "مانده",
  "موجودی",
  "قابل برداشت",
  "دارایی",
  "balance",
  "avl",
  "avail",
  "inventory",
  "bal",
];
const AMOUNT_WORDS = ["مبلغ", "amount", "amt"];
const GENERIC_TRANSACTION = /تراکنش|\btransaction\b/i;
const INTERNAL_TRANSFER = /انتقال\s+بین\s+حساب[‌\s]*های\s+(?:خود|شما)|\btransfer\s+between\s+(?:your\s+own|own)\s+accounts\b/i;
const OTP = /رمز\s*(?:پویا|یک\s*بار\s*مصرف|دوم|خرید)|کد\s*(?:تایید|تأیید|فعالسازی|فعال سازی|ورود)|\b(?:otp|one[ -]time (?:code|password|passcode|pin)|verification code|security code|do not share (?:this )?code)\b/i;
const REFERENCE = /(?:پیگیری|مرجع|پایانه|ارجاع|شناسه[ \t]+(?:تراکنش|پرداخت)|\b(?:terminal|tracking|reference|ref)\b)[ \t]*(?:number|no\.?|id|code)?[ \t]*[:：#-]?[ \t]*(?=[\p{L}\d-]*\d)[\p{L}\d-]+/giu;
const ACCOUNT = /(?:پرداخت از کارت|شماره[ \t]*کارت|حساب|کارت|\baccount\b|\bacct\b|\bcard\b|a\/c)[ \t]*(?:شماره|منتهی به|پایان|ending in|no\.?|number)?[ \t]*[:：#]?[ \t]*(?:[x*•·-]+[ \t]*)?((?:\d{4}[ .-]+){1,5}\d{4}|\d(?:[\d*x•·.-]{2,30})\d)(?![\d,٬٫])/giu;

const BANKS = [
  "ملت",
  "ملی",
  "صادرات",
  "تجارت",
  "سپه",
  "پاسارگاد",
  "سامان",
  "پارسیان",
  "رسالت",
  "آینده",
  "شهر",
  "مسکن",
  "کشاورزی",
  "رفاه",
  "اقتصاد نوین",
  "سینا",
  "کارآفرین",
  "خاورمیانه",
  "توسعه تعاون",
  "مهر ایران",
  "قرض الحسنه",
  "بلو",
  "ویپاد",
];

const CATEGORY_HINTS: [CategoryId, RegExp][] = [
  // "خرید اینترنتی" is online shopping, not an internet bill — keep قبض/شارژ explicit.
  ["bills", /قبض|شارژ\s*(اینترنت|موبایل)?|قبض\s*اینترنت|bill|topup|top-up/i],
  ["transport", /اسنپ|تپسی|تاکسی|مترو|بنزین|snapp|tapsi|uber|taxi|fuel/i],
  ["food", /رستوران|کافه|فست ?فود|restaurant|cafe|coffee|starbucks/i],
  ["grocery", /سوپرمارکت|هایپر|افق کوروش|grocery|market/i],
  ["health", /داروخانه|پزشک|بیمارستان|pharmacy|clinic|doctor/i],
  ["salary", /حقوق|salary|payroll/i],
  // «پایانه» (POS terminal) must not match the پایا transfer rail.
  ["transfer", /انتقال|کارت به کارت|پایا(?!نه)|ساتنا|\btransfer\b/i],
  ["shopping", /خرید\s*اینترنتی|خرید|فروشگاه|\bpos\b|purchase|\bshop/i],
];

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

// The lookarounds stop the hyphens of a card number (6104-3378-…) from being taken for minus signs.
// Dots group thousands only from two groups up (1.250.000), where they cannot be a decimal point.
const NUMBER = /(?<![\d,٬.])([+-][ \t]*)?(\d{1,3}(?:\.\d{3}){2,}|\d{1,3}(?:[,٬ ]\d{3})+|\d+)([.٫]\d+)?([+-]?)(?![\d,٬٫])/g;
const CURRENCY_AFTER = /^\s*(ریال|تومان|rials?\b|irr\b|tomans?\b|irt\b|usd\b|eur\b|\$|€)/i;
const CURRENCY_BEFORE = /(ریال|تومان|\brials?|\birr|\btomans?|\birt|\busd|\beur|\$|€)\s*$/i;
const ACCOUNT_BEFORE = /(حساب|کارت|account|acct|card|a\/c)\s*(شماره|no\.?|number)?\s*[:：#]?\s*$/i;
// The lookarounds keep reference and card numbers such as 123456-07-19 from being read as a date.
const FULL_DATE = /(?<![\d/.\-])(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})(?!\d)/;
const SHORT_DATE_TIME = /(?<!\d)(\d{2})(\d{2})-(\d{1,2}):(\d{2})(?!\d)/;
const TIME = /(?<![\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[ \t]*(a\.?m\.?|p\.?m\.?|ق\.?ظ|ب\.?ظ)(?!\p{L}))?(?![\d:])/iu;
export const MAX_SMS_LENGTH = 24_000;

function normalize(text: string): string {
  return toLatinDigits(text.normalize("NFKC"))
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/[−–]/g, "-");
}

export function normalizeSmsFingerprint(text: string): string {
  return normalize(text).toLowerCase().replace(/٬/g, ",").replace(/\s+/gu, " ").trim();
}

const has = (line: string, words: string[]) => {
  return firstIndex(line, words) !== -1;
};

const MONEY_WORDS = [
  ...EXPENSE_WORDS,
  ...INCOME_WORDS,
  ...BALANCE_WORDS,
  ...AMOUNT_WORDS,
  "ریال",
  "تومان",
  "rial",
  "irr",
  "toman",
];

/**
 * Whether the text talks about money at all. The clipboard holds whatever was copied last, so this is
 * what separates an SMS the parser merely struggled with from a shopping list that was never one.
 */
export function looksLikeBankSms(text: string): boolean {
  if (!text || text.length > MAX_SMS_LENGTH) return false;
  const normalized = normalize(text);
  return !OTP.test(normalized) && (has(normalized, MONEY_WORDS) || INTERNAL_TRANSFER.test(normalized));
}

function firstIndex(text: string, words: string[]) {
  const lower = text.toLowerCase();
  let best = -1;
  for (const w of words) {
    const i = /^[a-z]/.test(w) ? lower.search(new RegExp(`\\b${w}\\b`)) : lower.indexOf(w);
    if (i !== -1 && (best === -1 || i < best)) best = i;
  }
  return best;
}

/** The part of a line before it starts reporting the balance, which says nothing about this payment. */
function beforeBalance(line: string) {
  const cut = firstIndex(line, BALANCE_WORDS);
  return cut === -1 ? line : line.slice(0, cut);
}

type Found = {
  value: number;
  dotGroupedValue?: number;
  sign: "+" | "-" | "";
  index: number;
  end: number;
};

function numbersIn(line: string): Found[] {
  const found: Found[] = [];
  for (const match of line.matchAll(NUMBER)) {
    const digits = match[2].replace(/[,٬.\s]/g, "");
    if (digits.length > 13) continue;
    const tailSign = line.slice(match.index + match[0].length).match(/^[ \t]+([+-])(?=[ \t]*(?:$|[^\d \t]))/)?.[1];
    const sign = (match[1]?.trim() || match[4] || tailSign || "") as Found["sign"];
    found.push({
      value: Number(digits + (match[3]?.replace("٫", ".") ?? "")),
      dotGroupedValue: /^\d{1,3}$/.test(match[2]) && /^\.\d{3}$/.test(match[3] ?? "")
        ? Number(digits + match[3]?.slice(1))
        : undefined,
      sign,
      index: match.index,
      end: match.index + match[0].length,
    });
  }
  return found;
}

function currencyFor(value: string | undefined): Currency | null {
  if (!value) return null;
  if (/^(?:ریال|rials?|irr)$/i.test(value)) return "IRR";
  if (/^(?:تومان|tomans?|irt)$/i.test(value)) return "IRT";
  return /^(?:eur|€)$/i.test(value) ? "EUR" : "USD";
}

const jalaliDateParts = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function currentJalaliYear(): number {
  return Number(
    jalaliDateParts.formatToParts(new Date())
      .find((p) => p.type === "year")?.value,
  );
}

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
 * Banks write either the year or the day first, and the four-digit part says which; a two-digit year is
 * Jalali, since no Iranian bank writes a Gregorian one. Returns null when the numbers cannot be a date.
 */
function toGregorian(first: string, middle: string, last: string): [number, number, number] | null {
  const [a, b, c] = [first, middle, last].map(Number);
  const yearLast = last.length === 4 || (first.length < 4 && c > 31 && a <= 31);
  const [year, m, d] = yearLast ? [c, b, a] : [a, b, c];
  const y = year < 100 ? year + 1400 : year;
  return validDate(y, m, d);
}

type ExtractedDate = {
  /** Epoch ms of the written date, or null if none was provided or validated. */
  at: number | null;
  /** Whether a calendar date, rather than only a clock time, was found. */
  stated: boolean;
  clock: string | null;
  /** The text with the date and time taken out, so they cannot be mistaken for amounts. */
  rest: string;
};

function extractDate(text: string): ExtractedDate {
  let rest = text;
  let date: [number, number, number] | null = null;
  let time: [number, number, number] | null = null;
  let stated = false;

  const named = rest.match(PERSIAN_NAMED_DATE);
  if (named) {
    const day = Number(named[1]);
    const month = JALALI_MONTHS[named[2]];
    let year = Number(named[3]);
    if (year < 100) year += 1400;
    if (month) date = validDate(year, month, day);
    stated = date !== null;
    rest = rest.replace(named[0], " ");
  }

  const full = rest.match(FULL_DATE);
  if (full) {
    date ??= toGregorian(full[1], full[2], full[3]);
    stated = date !== null;
    rest = rest.replace(full[0], " ");
  }

  const short = rest.match(SHORT_DATE_TIME);
  if (short) {
    const [m, d] = [Number(short[1]), Number(short[2])];
    date ??= validDate(currentJalaliYear(), m, d);
    time = [Number(short[3]), Number(short[4]), 0];
    rest = rest.replace(short[0], " ");
  }

  const clock = rest.match(TIME);
  if (clock) {
    let hours = Number(clock[1]);
    if (clock[4]) {
      if (hours < 1 || hours > 12) hours = 24;
      else hours = hours % 12 + (/^[pب]/i.test(clock[4]) ? 12 : 0);
    }
    time ??= [hours, Number(clock[2]), Number(clock[3] ?? 0)];
    rest = rest.replace(clock[0], " ");
  }

  if (time && (time[0] >= 24 || time[1] >= 60 || time[2] >= 60)) time = null;
  const clockValue = time?.slice(0, 2).map((part) => String(part).padStart(2, "0")).join(":") ?? null;
  const at = date ? new Date(date[0], date[1] - 1, date[2], ...(time ?? [0, 0, 0] as const)).getTime() : null;
  return { at, stated, clock: clockValue, rest };
}

function detectBank(lines: string[], text: string): string {
  const headers = [lines[0] ?? "", lines.at(-1) ?? ""];
  for (const bank of BANKS) {
    const named = new RegExp(`بانک[ \\t]*${bank}(?![\\p{L}])`, "u");
    if (named.test(text) || headers.some((line) => line === bank)) return `بانک ${bank}`;
  }
  for (const line of headers) {
    const english = line.match(/^([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)?) Bank\s*[:.]?$/i);
    if (english) return `${english[1]} Bank`;
  }
  return "";
}

function detectHolder(text: string): string {
  const fa = text.match(/([\p{L} ]{2,30}?)\s*عزیز/u);
  if (fa) return fa[1].trim();
  const en = text.match(/\bdear\s+([A-Za-z][A-Za-z ]{1,30}?)[,.\n]/i);
  return en ? en[1].trim() : "";
}

function detectAccount(text: string): string {
  const match = text.matchAll(ACCOUNT).next().value;
  if (!match) return "";
  const digits = match[1].replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : "";
}

/** Who the money went to or came from, as the SMS words it, so the saved row is not left untitled. */
const MERCHANT = [
  /(?:خرید از|پرداخت به|واریز از|انتقال به|انتقال از|بابت|از طرف)\s+([^\n\d:،,.]{2,30})/,
  /(?:شرکت پرداخت|پذیرنده|فروشگاه)\s*[:：]?\s*([^\n]{2,40})/,
  /\bat\s+([A-Z][\w&' ]{1,28}?)(?=[.,]|\s+on\b|\s+for\b|$)/,
];
/** Words that follow a name but belong to the next clause, and words that are never a name at all. */
const TRAILING_WORD = /[\s-]+(به\s*)?(مبلغ|بمبلغ|ریال|تومان|amount|amt|of)\s*$/i;
const NEVER_A_NAME = /^(کارت|حساب|شماره|سپرده|account|card|a\/c)(?![\p{L}\d])/iu;

function suggestTitle(lines: string[], kindWords: string[]): string {
  for (const line of lines) {
    for (const pattern of MERCHANT) {
      const name = line.match(pattern)?.[1].replace(TRAILING_WORD, "").trim();
      if (name && name.length >= 2 && !NEVER_A_NAME.test(name)) return name;
    }
  }
  const label = lines.find((l) => !/\d/.test(l) && l.length <= 30 && has(l, kindWords));
  return label?.trim() ?? "";
}

type MonetaryCandidate = Pick<Found, "value" | "dotGroupedValue"> & { currency: Currency | null };
type AmountCandidate = MonetaryCandidate & { sign: Found["sign"]; score: number };

function extractAmounts(lines: string[], allowUnevidenced: boolean) {
  const candidates: AmountCandidate[] = [];
  let balance: MonetaryCandidate | null = null;
  let carryBalance = false;
  let carryAmount = false;
  const directions = [...EXPENSE_WORDS, ...INCOME_WORDS];

  for (const line of lines) {
    const numbers = numbersIn(line);
    if (!numbers.length) {
      if (has(line, BALANCE_WORDS)) {
        carryBalance = true;
        carryAmount = false;
      } else if (has(line, [...directions, ...AMOUNT_WORDS])) {
        carryBalance = false;
        carryAmount = true;
      }
      continue;
    }

    let reportingBalance = carryBalance;
    let amountLabel = carryAmount;
    carryBalance = false;
    carryAmount = false;
    let cursor = 0;

    for (const number of numbers) {
      const label = line.slice(cursor, number.index);
      const suffix = line.slice(number.end);
      cursor = number.end;
      if (ACCOUNT_BEFORE.test(label)) continue;
      const explicitAmount = has(label, AMOUNT_WORDS);
      const direction = has(label, directions) || INTERNAL_TRANSFER.test(label);
      const balanceLabel = has(label, BALANCE_WORDS);
      if (balanceLabel) reportingBalance = true;
      else if (explicitAmount || direction) reportingBalance = false;
      const currency = currencyFor(suffix.match(CURRENCY_AFTER)?.[1] ?? label.match(CURRENCY_BEFORE)?.[1]);

      if (reportingBalance || (numbers.length === 1 && has(suffix, BALANCE_WORDS) && !direction && !explicitAmount)) {
        const sign = number.sign === "-" ? -1 : 1;
        // A report may give ledger and available balances. "Balance" is the first reported snapshot.
        balance ??= {
          value: sign * number.value,
          dotGroupedValue: number.dotGroupedValue === undefined ? undefined : sign * number.dotGroupedValue,
          currency,
        };
        continue;
      }

      if (number.value <= 0) continue;
      const score = (explicitAmount || amountLabel ? 8 : 0) + (direction ? 4 : 0) +
        (currency ? 4 : 0) + (number.sign ? 3 : 0);
      amountLabel = false;
      if (score || (allowUnevidenced && GENERIC_TRANSACTION.test(label))) {
        candidates.push({ value: number.value, dotGroupedValue: number.dotGroupedValue, sign: number.sign, currency, score });
      }
    }
    if (has(line.slice(cursor), BALANCE_WORDS)) carryBalance = true;
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    amount: candidates[0],
    balance,
    ambiguousAmount: Boolean(candidates[1] && candidates[1].score >= candidates[0].score - 1),
  };
}

function monetaryValue(candidate: MonetaryCandidate, currency: Currency | null): number {
  if ((currency === "IRR" || currency === "IRT") && candidate.dotGroupedValue !== undefined) {
    return candidate.dotGroupedValue;
  }
  return candidate.value;
}

/** Parses financial evidence and leaves unstated fields for the user to confirm. */
export function parseBankSms(raw: string): ParsedSms | null {
  if (!raw || raw.length > MAX_SMS_LENGTH) return null;
  const normalized = normalize(raw);
  if (OTP.test(normalized)) return null;
  const internal = INTERNAL_TRANSFER.test(normalized);
  if (!has(normalized, MONEY_WORDS) && !internal) return null;
  const scrubbed = normalized.replace(ACCOUNT, " ").replace(REFERENCE, " ");
  const { at, stated, rest, clock } = extractDate(scrubbed);
  const lines = rest.split(/\n|(?<=[.;])\s+/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;

  const { amount, balance, ambiguousAmount } = extractAmounts(lines, Boolean(detectAccount(normalized) || has(normalized, BALANCE_WORDS)));
  if (!amount && !balance) return null;
  const body = lines.map(beforeBalance).join("\n");
  const expenseAt = firstIndex(body, EXPENSE_WORDS);
  const incomeAt = firstIndex(body, INCOME_WORDS);
  const balanceOnly = !amount && !internal && expenseAt === -1 && incomeAt === -1;
  let kind: TxKind | null = null;
  if (!balanceOnly) {
    if (internal) kind = "transfer";
    else if (amount?.sign) kind = amount.sign === "+" ? "income" : "expense";
    else if (incomeAt !== -1 && (expenseAt === -1 || incomeAt < expenseAt)) kind = "income";
    else if (expenseAt !== -1) kind = "expense";
  }
  // A currency from the amount carries over to an unlabelled balance, and a single explicit balance
  // currency can label an unstated amount. Explicitly different currencies are preserved separately.
  const currency = amount?.currency ?? balance?.currency ?? null;
  const balanceCurrency = balance?.currency ?? (balance ? currency : null);
  const bank = detectBank(lines, normalized);
  const hinted = CATEGORY_HINTS.find(([, pattern]) => pattern.test(normalized))?.[0];
  const words = kind === "income" ? INCOME_WORDS : EXPENSE_WORDS;
  return {
    kind,
    amount: amount ? monetaryValue(amount, currency) : 0,
    currency,
    balanceCurrency,
    balanceOnly,
    ambiguousAmount: ambiguousAmount || (!balanceOnly && !amount),
    bank,
    balance: balance ? monetaryValue(balance, balanceCurrency) : null,
    at,
    dateStated: stated,
    timeStated: clock !== null,
    clock,
    holder: detectHolder(normalized),
    account: detectAccount(normalized),
    suggestedTitle: amount ? suggestTitle(normalized.split("\n"), words) : bank,
    category: amount ? hinted ?? "other" : "other",
  };
}

function splitBlockByBalances(block: string): string[] {
  const rawLines = block
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length <= 1) return [block];

  const segments: string[][] = [];
  let current: string[] = [];
  let waitingBalanceNum = false;
  let balanceCount = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const norm = normalize(line);
    const nums = numbersIn(norm.replace(ACCOUNT, " ").replace(REFERENCE, " "));
    const hasBalWord = has(norm, BALANCE_WORDS);
    current.push(line);

    const completedBalance = (hasBalWord && nums.length > 0) || (waitingBalanceNum && nums.length > 0);
    waitingBalanceNum = hasBalWord && nums.length === 0;

    if (completedBalance) {
      balanceCount += 1;
      const next = rawLines[i + 1];
      if (next) {
        const nextNorm = normalize(next);
        const nextHasDateOrTime =
          FULL_DATE.test(nextNorm) || SHORT_DATE_TIME.test(nextNorm) || TIME.test(nextNorm);
        const nextHasMoneyOrBank =
          has(nextNorm, MONEY_WORDS) || BANKS.some((b) => nextNorm.includes(b));
        if (nextHasDateOrTime && !nextHasMoneyOrBank) {
          current.push(next);
          i += 1;
        }
      }
      segments.push(current);
      current = [];
    }
  }

  if (current.length > 0) {
    if (segments.length > 0) {
      const trailingText = current.join("\n");
      if (looksLikeBankSms(trailingText)) segments.push(current);
      else segments[segments.length - 1].push(...current);
    } else {
      segments.push(current);
    }
  }

  if (balanceCount < 2 || segments.length < 2) return [block];
  return segments.map((s) => s.join("\n"));
}

/**
 * Parses one or multiple bank SMS messages pasted together.
 */
export function parseBankSmsBatch(raw: string): { sms: string; parsed: ParsedSms }[] {
  if (!raw || raw.length > MAX_SMS_LENGTH) return [];
  const paragraphs = raw.replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Some SMS clients add blank lines between sections of a single bank notice.
  const blocks: string[] = [];
  for (const paragraph of paragraphs) {
    const previous = blocks.at(-1);
    const normalized = normalize(paragraph);
    const line = normalized.split("\n")[0].trim();
    const continuesBalance = firstIndex(line, BALANCE_WORDS) === 0;
    const continuesMetadata = !looksLikeBankSms(normalized) && (
      /^(?:تاریخ|زمان|ساعت|شماره (?:پیگیری|مرجع)|date\b|time\b|reference\b)/i.test(line) ||
      FULL_DATE.test(line) || PERSIAN_NAMED_DATE.test(line)
    );
    if (previous && looksLikeBankSms(previous) && (continuesMetadata || (continuesBalance && !has(normalize(previous), BALANCE_WORDS)))) {
      blocks[blocks.length - 1] = `${previous}\n${paragraph}`;
    } else {
      blocks.push(paragraph);
    }
  }

  const chunks = blocks.flatMap(splitBlockByBalances);
  const results: { sms: string; parsed: ParsedSms }[] = [];

  for (const chunk of chunks) {
    const parsed = parseBankSms(chunk);
    if (parsed) results.push({ sms: chunk, parsed });
  }

  if (results.length > 0) return results;

  const single = parseBankSms(raw);
  return single ? [{ sms: raw.trim(), parsed: single }] : [];
}
