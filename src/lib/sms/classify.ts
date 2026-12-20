import type { TxKind } from "../types";

export const EXPENSE_WORDS = [
  "برداشت", "خرید", "پرداخت", "کسر", "پرید", "کم شد", "انتقال از", "کارمزد", "قسط", "اقساط",
  "debit", "debited", "withdraw", "withdrawal", "purchase", "paid", "spent", "payment", "fee", "installment",
];
export const INCOME_WORDS = [
  "واریز", "دریافت", "نشست", "اضافه شد", "سود", "حقوق", "برگشت وجه", "استرداد",
  "credit", "credited", "deposit", "deposited", "received", "refund", "reversal", "salary", "payroll",
];
export const BALANCE_WORDS = ["مانده", "موجودی", "قابل برداشت", "balance", "avl", "avail", "inventory", "bal"];
export const AMOUNT_WORDS = ["مبلغ", "amount", "amt"];
export const GENERIC_TRANSACTION = /تراکنش|\btransaction\b/i;
export const INTERNAL_TRANSFER = /انتقال\s+بین\s+حساب[‌\s]*های\s+(?:خود|شما)|\btransfer\s+between\s+(?:your\s+own|own)\s+accounts\b/i;
const OTP = /رمز\s*(?:پویا|یک\s*بار\s*مصرف|دوم|خرید)|کد\s*(?:ت[اأ]یید|فعال\s*سازی|ورود|احراز|امنیتی)|\b(?:otp|one[ -]time (?:code|password|passcode|pin)|verification code|security code|do not share (?:this )?code)\b/i;
const FAILED = /ناموفق|ت[اأ]یید نشد|انجام نشد|رد (?:شد|تراکنش)|موجودی (?:ناکافی|کافی نیست)|عدم موفقیت|خطا در (?:پرداخت|تراکنش|انتقال|برداشت)|\b(?:failed|declined|unsuccessful|rejected|insufficient funds|not (?:completed|successful|approved))\b/i;
const PROMOTION = /قرعه\s*کشی|جشنواره|تخفیف|تبلیغات|جایزه|پیشنهاد ویژه|لغو\s*\d|\b(?:promotion|promo|offer ends|special offer|discount|prize|giveaway|cashback offer)\b/i;
const INFORMATIONAL = /سررسید|موعد پرداخت|در انتظار|برنامه\s*ریزی شده|درخواست[^\n]{0,40}(?:ثبت شد|دریافت شد|در حال)|پرداخت کنید|قابل پرداخت|یادآوری|مسدود(?:ی| شد)|فعال\s*سازی|\b(?:scheduled|pending|due date|due on|reminder|request received|account blocked|card blocked|will be (?:debited|credited|paid))\b/i;

const boundaries = new Map([...EXPENSE_WORDS, ...INCOME_WORDS, ...BALANCE_WORDS, ...AMOUNT_WORDS,
  "rial", "irr", "toman", "irt", "ریال", "تومان"].map((word) => [
  word, new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, "iu"),
]));
// Persian labels may be attached to a value, but never to the middle of another word.
export function firstIndex(text: string, words: readonly string[]): number {
  let first = -1;
  for (const word of words) {
    const index = text.search(boundaries.get(word) ?? word);
    if (index >= 0 && (first < 0 || index < first)) first = index;
  }
  return first;
}
export const has = (text: string, words: readonly string[]) => firstIndex(text, words) >= 0;

export type Rejection = "otp" | "failed" | "promotion" | "informational";
export type SmsType = "purchase" | "withdrawal" | "deposit" | "incoming-transfer" | "outgoing-transfer" |
  "card-transfer" | "internal-transfer" | "salary" | "atm" | "fee" | "refund" | "reversal" |
  "loan" | "installment" | "balance" | "unknown";

export const hasFinancialEvidence = (text: string) =>
  has(text, [...EXPENSE_WORDS, ...INCOME_WORDS, ...BALANCE_WORDS, ...AMOUNT_WORDS]) ||
  INTERNAL_TRANSFER.test(text) || GENERIC_TRANSACTION.test(text) ||
  /(?:کارت\s*به\s*کارت|ساتنا|پایا(?!نه)|\btransfer\b)/i.test(text);

export function rejectSmsText(text: string): Rejection | null {
  if (OTP.test(text)) return "otp";
  if (PROMOTION.test(text)) return "promotion";
  if (INFORMATIONAL.test(text)) return "informational";
  const completedRefund = /(?:برگشت|استرداد)[^\n]{0,35}(?:واریز|انجام شد)|(?:refunded|reversed|refund credited)/i.test(text);
  if (FAILED.test(text) && !completedRefund) return "failed";
  return null;
}

const types: [SmsType, RegExp, TxKind?][] = [
  ["reversal", /برگشت (?:وجه|تراکنش)|ابطال تراکنش|\brevers(?:al|ed)\b/i],
  ["refund", /استرداد|بازگشت وجه|\brefund(?:ed)?\b/i, "income"],
  ["atm", /خودپرداز|\batm\b/i, "expense"],
  ["fee", /^(?:کارمزد|fee)\b|(?:^|\n)(?:کسر )?کارمزد|bank fee/i, "expense"],
  ["installment", /(?:قسط|اقساط|installment)/i, "expense"],
  ["loan", /(?<!\p{L})(?:تسهیلات|وام|loan)(?!\p{L})/iu],
  ["salary", /حقوق|\b(?:salary|payroll)\b/i, "income"],
  ["card-transfer", /کارت\s*به\s*کارت|\bcard[ -]to[ -]card\b/i],
  ["incoming-transfer", /(?:انتقال|حواله)\s+(?:ورودی|دریافتی|به حساب شما)|واریز[^\n]{0,30}(?:پایا(?!نه)|ساتنا)|\bincoming transfer\b/i, "income"],
  ["outgoing-transfer", /(?:انتقال|حواله)\s+(?:خروجی|از حساب|ارسالی)|برداشت[^\n]{0,30}(?:پایا(?!نه)|ساتنا)|\boutgoing transfer\b/i, "expense"],
  ["purchase", /خرید|\bpurchase\b/i, "expense"],
  ["withdrawal", /برداشت|\b(?:debit|debited|withdraw(?:al)?)\b/i, "expense"],
  ["deposit", /واریز|\b(?:deposit(?:ed)?|credit(?:ed)?)\b/i, "income"],
];

export function classifyTransaction(body: string, sign: string, balanceOnly: boolean) {
  if (balanceOnly) return { type: "balance", kind: null } as const;
  if (INTERNAL_TRANSFER.test(body)) return { type: "internal-transfer", kind: "transfer" } as const;
  const [type, , defaultKind] = types.find(([, pattern]) => pattern.test(body)) ?? ["unknown"];
  const expense = has(body, EXPENSE_WORDS);
  const income = has(body, INCOME_WORDS);
  const signedKind = sign === "+" ? "income" : sign === "-" ? "expense" : null;
  const reversal = type === "refund" || type === "reversal";
  const expenseEvidence = reversal ? /(?:برداشت|کسر|debited)[^\n]{0,24}(?:شد|from)/i.test(body) : expense;
  const incomeEvidence = reversal ? /واریز|credited|واریز شد|refunded/i.test(body) : income;
  const explicit = expenseEvidence === incomeEvidence ? null : expenseEvidence ? "expense" : "income";
  return {
    type,
    kind: expenseEvidence && incomeEvidence || (explicit && signedKind && explicit !== signedKind)
      ? null
      : signedKind ?? explicit ?? defaultKind ?? null,
  };
}
