import { convertMoney, moneyToMinor } from "./finance";
import { detectSmsBank, findBank } from "./sms/banks";
import { BALANCE_WORDS, EXPENSE_WORDS, INCOME_WORDS,
  has, firstIndex, hasFinancialEvidence, rejectSmsText, classifyTransaction, type Rejection, type SmsType } from "./sms/classify";
import { extractIdentifiers } from "./sms/identifiers";
import { extractSmsDate, hasDateSyntax, hasDateOrTimeSyntax } from "./sms/dates";
import { extractAmounts, monetaryValue, numbersIn } from "./sms/money";
import { MAX_SMS_LENGTH, normalizeSms } from "./sms/normalize";
import { matchSmsTemplate } from "./sms/templates";

export { MAX_SMS_LENGTH, normalizeSmsFingerprint } from "./sms/normalize";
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
  bankId: string | null;
  bankEvidence: "header" | "sender" | "conflict" | null;
  sender: string | null;
  template: string | null;
  type: SmsType;
  confidence: "high" | "partial";
  transactionAmount: number | null;
  amountMinor: number | null;
  amountToman: number | null;
  availableBalance: number | null;
  availableBalanceCurrency: Currency | null;
  ambiguousBalance: boolean;
  accountIdentifier: string | null;
  cardIdentifier: string | null;
  accountAmbiguous: boolean;
  reference: string | null;
  tracking: string | null;
  merchant: string | null;
  writtenDate: string | null;
  /** Last digits of the account or card mentioned, if any. */
  account: string;
  suggestedTitle: string;
  category: CategoryId;
};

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

/** Local pre-screen for deciding whether clipboard text belongs in the import editor. */
export function looksLikeBankSms(text: string): boolean {
  if (!text || text.length > MAX_SMS_LENGTH) return false;
  const normalized = normalizeSms(text);
  return rejectSmsText(normalized) === null && hasFinancialEvidence(normalized);
}

/** The part of a line before it starts reporting the balance, which says nothing about this payment. */
function beforeBalance(line: string) {
  const cut = firstIndex(line, BALANCE_WORDS);
  return cut === -1 ? line : line.slice(0, cut);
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

function suggestMerchant(lines: string[]): string {
  for (const line of lines) {
    for (const pattern of MERCHANT) {
      const name = line.match(pattern)?.[1].replace(TRAILING_WORD, "").trim();
      if (name && name.length >= 2 && !NEVER_A_NAME.test(name)) return name;
    }
  }
  return "";
}

function suggestTitle(lines: string[], kindWords: string[]): string {
  const label = lines.find((l) => !/\d/.test(l) && l.length <= 30 && has(l, kindWords));
  return suggestMerchant(lines) || label?.trim() || "";
}

export type SmsAnalysis =
  | { status: "recognized"; parsed: ParsedSms }
  | { status: "rejected"; reason: Rejection }
  | { status: "unsupported"; bank: string; reason: "empty" | "too-long" | "no-financial-evidence" | "missing-fields" };

export function analyzeBankSms(raw: string, metadata: { sender?: string } = {}): SmsAnalysis {
  if (typeof raw !== "string" || !raw.trim()) return { status: "unsupported", bank: "", reason: "empty" };
  if (raw.length > MAX_SMS_LENGTH) return { status: "unsupported", bank: "", reason: "too-long" };
  const normalized = normalizeSms(raw);
  const rejection = rejectSmsText(normalized);
  if (rejection) return { status: "rejected", reason: rejection };
  const sender = typeof metadata.sender === "string" && metadata.sender.length <= 64
    ? normalizeSms(metadata.sender).trim() || null : null;
  const { bank: definition, evidence } = detectSmsBank(normalized, sender);
  // Preserve explicit, unknown English headers for editing; they have no registry identity.
  const unknownHeader = normalized.trim().split("\n")[0]?.match(/^(?:[A-Za-z]+ ){1,3}Bank$/i)?.[0];
  const bank = definition?.fa ?? (evidence === "conflict" ? "" : unknownHeader ?? "");
  if (!hasFinancialEvidence(normalized)) return { status: "unsupported", bank, reason: "no-financial-evidence" };
  const template = matchSmsTemplate(definition, normalized);
  const { rest: scrubbed, ...identifiers } = extractIdentifiers(normalized);
  const { at, stated, rest, clock, writtenDate } = extractSmsDate(scrubbed, template);
  const lines = rest.split(/\n|(?<=[.;])\s+/).map((line) => line.trim()).filter(Boolean);
  const extracted = extractAmounts(lines, Boolean(identifiers.account || has(normalized, BALANCE_WORDS)));
  const { amount, availableBalance, ambiguousBalance } = extracted;
  const balance = extracted.balance ?? availableBalance;
  if (!amount && !balance) return { status: "unsupported", bank, reason: "missing-fields" };
  const body = lines.map(beforeBalance).join("\n");
  const balanceOnly = !amount && !hasFinancialEvidence(body);
  const { kind, type } = classifyTransaction(body, amount?.sign ?? "", balanceOnly);
  // A single currency can label both amounts in a notice. Preserve explicit differences.
  const currency = amount?.currency ?? balance?.currency ?? null;
  const balanceCurrency = balance?.currency ?? (balance ? currency : null);
  const availableBalanceCurrency = availableBalance?.currency ?? (availableBalance ? balanceCurrency : null);
  const value = amount ? monetaryValue(amount, currency) : null;
  const amountMinor = value !== null && currency && !extracted.ambiguousAmount ? moneyToMinor(value, currency) : null;
  const balanceValue = balance ? monetaryValue(balance, balanceCurrency) : null;
  const validBalance = balanceValue !== null && (!balanceCurrency || moneyToMinor(balanceValue, balanceCurrency) !== null);
  const ambiguousAmount = extracted.ambiguousAmount || (!balanceOnly && (!amount || Boolean(currency && amountMinor === null)));
  const hinted = CATEGORY_HINTS.find(([, pattern]) => pattern.test(body))?.[0];
  const words = kind === "income" ? INCOME_WORDS : EXPENSE_WORDS;
  const title = amount ? suggestTitle(normalized.split("\n"), words) : bank;
  const confidence = definition && kind && amountMinor !== null && stated && clock && identifiers.account &&
    !identifiers.accountAmbiguous && !ambiguousBalance && (!balance || validBalance) ? "high" : "partial";
  if (balanceOnly && !validBalance) return { status: "unsupported", bank, reason: "missing-fields" };
  return { status: "recognized", parsed: {
    kind, type, confidence, bank, bankId: definition?.id ?? null, bankEvidence: evidence, sender, template,
    amount: value ?? 0, transactionAmount: !ambiguousAmount ? value : null, amountMinor,
    amountToman: value !== null && amountMinor !== null && currency ? convertMoney(value, currency, "IRT") : null,
    currency, balanceCurrency: validBalance ? balanceCurrency : null, balanceOnly, ambiguousAmount,
    balance: validBalance ? balanceValue : null,
    availableBalance: availableBalance ? monetaryValue(availableBalance, availableBalanceCurrency) : null,
    availableBalanceCurrency, ambiguousBalance,
    at, dateStated: stated, timeStated: clock !== null, clock, writtenDate,
    ...identifiers, suggestedTitle: title, merchant: amount ? suggestMerchant(normalized.split("\n")) || null : null,
    category: amount ? hinted ?? "other" : "other",
  } };
}

export function parseBankSms(raw: string, metadata?: { sender?: string }): ParsedSms | null {
  const result = analyzeBankSms(raw, metadata);
  return result.status === "recognized" ? result.parsed : null;
}

function normLine(line: string) {
  return normalizeSms(line).trim();
}

function isFullBankHeader(line: string) {
  const text = normLine(line);
  return findBank(text) !== undefined && /(?:بانک|موسسه|مؤسسه|\bbank\b)/i.test(text);
}

/** A sign-off such as «بلو», as opposed to a header such as «بانک سامان». */
function isShortBrand(line: string) {
  const text = normLine(line);
  return findBank(text) !== undefined && !isFullBankHeader(line);
}

function laterSameBrand(lines: string[], start: number, brand: string) {
  const id = findBank(normLine(brand))?.id;
  for (let i = start; i < lines.length; i++) {
    if (isFullBankHeader(lines[i])) return false;
    if (isShortBrand(lines[i]) && findBank(normLine(lines[i]))?.id === id) return true;
  }
  return false;
}

/**
 * Blu closes a notice with the brand on its own line after the date.
 * The same word opens the next notice when that notice does not sign off with it again.
 */
function brandClosesCurrentNotice(lines: string[], index: number) {
  if (!isShortBrand(lines[index] ?? "")) return false;
  const next = lines[index + 1];
  if (!next || isFullBankHeader(next)) return true;
  if (!hasFinancialEvidence(normLine(next))) return false;
  return laterSameBrand(lines, index + 1, lines[index]);
}

function splitBlockByHeaders(block: string): string[] {
  const lines = block.split("\n");
  const parts: string[] = [];
  let from = 0;
  let hasTransaction = false;
  for (let i = 0; i < lines.length; i++) {
    const line = normalizeSms(lines[i]);
    const following = normalizeSms(lines[i + 1] ?? "");
    const preceding = normalizeSms(lines[i - 1] ?? "");
    const alreadyNamed = lines.slice(from, i).some((item) => findBank(normalizeSms(item)));
    const footer = hasDateOrTimeSyntax(preceding) && !alreadyNamed && brandClosesCurrentNotice(lines, i);
    if (hasTransaction && findBank(line) && hasFinancialEvidence(following) && !footer) {
      parts.push(lines.slice(from, i).join("\n"));
      from = i;
      hasTransaction = false;
    }
    hasTransaction ||= hasFinancialEvidence(line);
  }
  parts.push(lines.slice(from).join("\n"));
  return parts;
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
    const norm = normalizeSms(line);
    const nums = numbersIn(extractIdentifiers(norm).rest);
    const hasBalWord = has(norm, BALANCE_WORDS);
    current.push(line);

    const completedBalance = (hasBalWord && nums.length > 0) || (waitingBalanceNum && nums.length > 0);
    waitingBalanceNum = hasBalWord && nums.length === 0;

    if (completedBalance) {
      // A second balance in the same notice is an available/ledger pair, not a new SMS.
      const following = normalizeSms(rawLines[i + 1] ?? "");
      if (firstIndex(following, BALANCE_WORDS) === 0) continue;
      balanceCount += 1;
      while (i + 1 < rawLines.length) {
        const nextNorm = normalizeSms(rawLines[i + 1]);
        const metadata = hasDateOrTimeSyntax(nextNorm) && !hasFinancialEvidence(nextNorm) && !findBank(nextNorm);
        if (!metadata) break;
        current.push(rawLines[i + 1]);
        i += 1;
      }
      if (
        i + 1 < rawLines.length &&
        !current.some((item) => findBank(normalizeSms(item))) &&
        hasDateOrTimeSyntax(normalizeSms(rawLines[i] ?? "")) &&
        brandClosesCurrentNotice(rawLines, i + 1)
      ) {
        current.push(rawLines[i + 1]);
        i += 1;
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
  if (typeof raw !== "string" || !raw || raw.length > MAX_SMS_LENGTH) return [];
  const paragraphs = raw.replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .split(/\n[ \t]*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  // Some SMS clients add blank lines between sections of a single bank notice.
  const blocks: string[] = [];
  for (const paragraph of paragraphs) {
    const previous = blocks.at(-1);
    const normalized = normalizeSms(paragraph);
    const line = normalized.split("\n")[0].trim();
    const continuesBalance = firstIndex(line, BALANCE_WORDS) === 0;
    const continuesMetadata = !looksLikeBankSms(normalized) && (
      /^(?:تاریخ|زمان|ساعت|شماره (?:پیگیری|مرجع)|date\b|time\b|reference\b)/i.test(line) ||
      hasDateSyntax(line)
    );
    if (previous && looksLikeBankSms(previous) && (continuesMetadata || (continuesBalance && !has(normalizeSms(previous), BALANCE_WORDS)))) {
      blocks[blocks.length - 1] = `${previous}\n${paragraph}`;
    } else {
      blocks.push(paragraph);
    }
  }

  const chunks = blocks.flatMap(splitBlockByHeaders).flatMap(splitBlockByBalances);
  const results: { sms: string; parsed: ParsedSms }[] = [];

  for (const chunk of chunks) {
    const parsed = parseBankSms(chunk);
    if (parsed) results.push({ sms: chunk, parsed });
  }

  if (results.length || chunks.length !== 1) return results;
  const single = parseBankSms(raw);
  return single ? [{ sms: raw.trim(), parsed: single }] : [];
}
