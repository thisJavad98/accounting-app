import { normalizeSms } from "./sms/normalize";
import { findBank } from "./sms/banks";
import { moneyToMinor } from "./finance";
import type { CategoryId, Currency } from "./types";

export type VoiceExpense = {
  title: string;
  amount: number | null;
  currency: Currency;
  category: CategoryId;
  bank: string;
  ambiguousBank: boolean;
  checkAmount: boolean;
};

const numbers = new Map(Object.entries({
  صفر: 0, یه: 1, یک: 1, دو: 2, سه: 3, چهار: 4, چار: 4, پنج: 5, شش: 6, شیش: 6, هفت: 7, هشت: 8, نه: 9,
  ده: 10, یازده: 11, دوازده: 12, سیزده: 13, چهارده: 14, پونزده: 15, پانزده: 15, شانزده: 16,
  هفده: 17, هجده: 18, هیجده: 18, نوزده: 19, بیست: 20, سی: 30, چهل: 40, پنجاه: 50, پنجا: 50, شصت: 60,
  هفتاد: 70, هشتاد: 80, نود: 90, صد: 100, یکصد: 100, دویست: 200, دیویست: 200, سیصد: 300,
  چهارصد: 400, پونصد: 500, پانصد: 500, ششصد: 600, هفتصد: 700, هشتصد: 800, نهصد: 900, نیم: 0.5,
}));
const scales = new Map(Object.entries({
  هزار: 1000, هزارتا: 1000, میلیون: 1e6, ملیون: 1e6, میلیارد: 1e9, ملیارد: 1e9,
}));
const units = new Map<string, Currency>([
  ["تومن", "IRT"], ["تومان", "IRT"], ["تومانی", "IRT"], ["تومنی", "IRT"], ["تومنم", "IRT"],
  ["ریال", "IRR"], ["ریالی", "IRR"], ["دلار", "USD"], ["یورو", "EUR"],
]);

function tokenize(text: string) {
  const words = normalizeSms(text).toLowerCase()
    .replace(/[\u064b-\u065fـ]/g, "")
    .replace(/(?<=\d)[,٬](?=\d{3}(?!\d))/g, "")
    .replace(/٫/g, ".")
    .replace(/هز\s*\n\s*ار|هزا\s*\n\s*ر/g, "هزار")
    .replace(/(تومن|تومان|ریال)و(?=\s)/g, "$1 و")
    .replace(/(هزار|میلیون|میلیارد)(تومن|تومان|ریال)/g, "$1 $2")
    .replace(/(یک|سه|چهار|پنج|شش|هفت|هشت|نه) صد(?=\s|$)/g, "$1صد")
    .replace(/سهصد/g, "سیصد")
    .replace(/پنجصد/g, "پانصد")
    .replace(/دو صد/g, "دویست")
    .replace(/(صد|بیست|سی|چهل|پنجاه|شصت|هفتاد|هشتاد|نود|هزار|میلیون)و(?=\s)/g, "$1 و")
    .match(/\d+(?:\.\d+)?|\p{L}+|[،.,؛!?؟\n]/gu) ?? [];
  // Whisper sometimes joins صد to the preceding word (ناهارصد).
  return words.flatMap((word) =>
    word.length > 4 && word.endsWith("صد") ? [word.slice(0, -2), "صد"] : [word]);
}

function numeric(word: string) {
  return /^\d/.test(word) ? Number(word) : numbers.get(word);
}

// Accumulate descending groups, keeping the conjunction inside compound numbers.
function readMoney(words: string[], start: number, fallback: Currency) {
  // Never turn a bare scale after a garbled number into a made-up price.
  if (scales.has(words[start])) {
    const unit = units.get(words[start + 1]);
    if (unit) return { start, end: start + 2, amount: null, currency: unit, checkAmount: true };
    return;
  }
  let total = 0;
  let group = 0;
  let lastScale = Infinity;
  let end = start;
  while (end < words.length) {
    const i = end > start && words[end] === "و" ? end + 1 : end;
    const scale = scales.get(words[i]);
    if (scale && scale < lastScale) {
      if (!group) break;
      total += group * scale;
      group = 0;
      lastScale = scale;
    } else {
      const n = numeric(words[i]);
      if (n === undefined || (end > start && i === end && group)) break;
      if (end > start && (/^(تا|عدد|کیلو|بسته|نفر|دونه)$/.test(words[i + 1]) || n >= lastScale)) break;
      if (n === 0.5 && total && !group && !scales.has(words[i + 1])) {
        total += lastScale / 2;
      } else {
        if (group && n >= group && n !== 0.5) break;
        group += n;
      }
    }
    end = i + 1;
  }
  if (end === start) return;
  const unit = units.get(words[end]);
  if (!unit && (/^(تا|عدد|کیلو|گرم|لیتر|بسته|نفر|دونه|دست|جفت|قرص|بار)$/.test(words[end]) ||
    /^(ساعت|کارت|شماره|آخر|حساب)$/.test(words[start - 1]))) return;
  // Incomplete or ambiguous scales require an explicit correction.
  if (!unit && lastScale >= 1e6 && total > 0 && words[end] === "و" &&
      scales.get(words[end + 2]) === 1000 && units.has(words[end + 3])) {
    return { start, end: end + 4, amount: null, currency: units.get(words[end + 3])!, checkAmount: true };
  }
  const shortScale = lastScale >= 1e6 && total > 0 && group > 0 && group < 1000;
  const amount = total + group;
  if (!unit && amount < 1000) return;
  const currency = unit ?? fallback;
  if (amount <= 0 || moneyToMinor(amount, currency) === null || (currency === "IRT" && !Number.isInteger(amount))) return;
  return { start, end: end + Number(!!unit), amount: shortScale ? null : amount, currency, checkAmount: shortScale || !unit || (currency === "IRT" && amount < 1000) };
}

const fillers = new Set("من امروز الان هم بعد بعدش دیگه برای واسه بابت پول مبلغ قیمت به از با تو توی و رو را دادم دادیم کردم کردیم شد بوده بود پرداخت پرداختم کرده داد داده خریدم خریدیم خریدن کردن گرفتم گرفتیم زدم کشیدم خرج هزینه کارت حساب کارتم حسابم بانک بانکی روی".split(" "));
const separator = /^(و|بعد|بعدش|سپس|همچنین|[،.,؛!?؟\n])$/;

function describe(words: string[], known: Map<string, string>) {
  const title: string[] = [];
  const banks = new Set<string>();
  let unknown = false;
  let afterPayment = false;
  for (let i = 0; i < words.length; i++) {
    const cue = /^(با|از|بانک|بانکی|کارت|حساب|کارتم|حسابم)$/.test(words[i - 1]);
    let found = false;
    for (let size = Math.min(5, words.length - i); size > 0; size--) {
      const phrase = words.slice(i, i + size).join(" ");
      if (!cue && !phrase.includes("بانک") && !/^(بلو|ویپاد|ملت|ملی|سپه|تجارت|صادرات|پاسارگاد)$/.test(phrase)) continue;
      const name = phrase.replace(/م$/, "");
      const bank = known.get(phrase) ?? findBank(phrase)?.fa ?? (cue ? known.get(name) ?? findBank(name)?.fa : undefined);
      if (!bank) continue;
      if (title.length && cue) afterPayment = true;
      banks.add(bank);
      i += size - 1;
      found = true;
      break;
    }
    if (found) continue;
    if (words[i] === "بانک" || (words[i] === "یا" && banks.size)) unknown = true;
    if (!afterPayment && !fillers.has(words[i]) && !separator.test(words[i])) title.push(words[i]);
  }
  if (!banks.size && words.some((word) => /^(کارت|حساب|بانکی)$/.test(word))) unknown = true;
  return { title: title.join(" "), bank: banks.size === 1 && !unknown ? [...banks][0] : "", ambiguousBank: unknown || banks.size > 1 };
}

function categoryFor(title: string): CategoryId {
  if (/تاکسی|مترو|بنزین|اتوبوس|کرایه|تپسی|اسنپ(?! ?فود)|پارکینگ/.test(title)) return "transport";
  if (/ناهار|نهار|شام|صبحانه|صبحونه|قهوه|کافه|رستوران|پیتزا|غذا|ساندویچ|اسنپ ?فود/.test(title)) return "food";
  if (/نان|نون|سوپر|میوه|گوشت|مرغ|شیر|پنیر|برنج|ماست|تخم مرغ/.test(title)) return "grocery";
  if (/قبض|شارژ|اینترنت/.test(title)) return "bills";
  if (/دارو|دکتر|پزشک|درمان/.test(title)) return "health";
  if (/لباس|کفش|کیف|شلوار/.test(title)) return "shopping";
  if (/اجاره|تعمیر/.test(title)) return "home";
  if (/سینما|تفریح/.test(title)) return "fun";
  return "other";
}

export function parseVoiceExpenses(text: string, fallback: Currency = "IRT", bankNames: string[] = []): VoiceExpense[] {
  const known = new Map(bankNames.map((name) => [tokenize(name).join(" "), findBank(name)?.fa ?? name]));
  const words = tokenize(text.slice(0, 4000));
  // Apply a shared bank only when the speaker explicitly says all purchases
  // used it. A single bank on the last expense alone is not enough.
  const all = words.findIndex((word) => /^(همه|همشو|همش|همشون|همشونو|هرچی)$/.test(word));
  const shared = all >= 0 ? describe(words.slice(all), known) : undefined;
  if (shared?.bank && !shared.ambiguousBank) words.splice(all, 1);
  // Whisper can spell صد as its homophone سد. Only normalize it inside a price.
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "سد" && (scales.has(words[i + 1]) ||
      (words[i + 1] === "و" && numeric(words[i + 2]) !== undefined && scales.has(words[i + 3])))) {
      words[i] = "صد";
    }
  }
  const prices: NonNullable<ReturnType<typeof readMoney>>[] = [];
  for (let i = 0; i < words.length; i++) {
    const price = readMoney(words, i, fallback);
    if (!price) continue;
    prices.push(price);
    i = price.end - 1;
  }

  // A pause between prices usually separates purchases. Without a pause,
  // keep a trailing bank with the previous item, or the next title with its price.
  let start = 0;
  return prices.map(({ start: at, end, amount, currency, checkAmount }, index) => {
    const before = words.slice(start, at);
    const gap = words.slice(end, prices[index + 1]?.start);
    let cut = gap.length;
    if (prices[index + 1]) {
      const pause = gap.findIndex((word) => separator.test(word));
      if (pause >= 0) cut = pause;
      else if (describe(before, known).title) {
        cut = 0;
        while (cut < Math.min(12, gap.length) && !describe(gap.slice(0, cut + 1), known).title) cut++;
      }
    }
    start = end + cut;
    const fields = describe([...before, ...gap.slice(0, cut)], known);
    if (!fields.bank && !fields.ambiguousBank && shared?.bank) fields.bank = shared.bank;
    return { ...fields, category: categoryFor(fields.title), amount, currency, checkAmount };
  });
}
