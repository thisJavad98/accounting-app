import { dayKey, todayKey } from "./dates";
import { newId } from "./format";
import { convertMoney, isIranianCurrency, moneyToMinor, transactionCurrency } from "./finance";
import { normalizeBankKey } from "./inventory";
import { analyzeBankSms, normalizeSmsFingerprint, parseBankSmsBatch, type ParsedSms, type SmsAnalysis } from "./sms-parser";
import type { Account, Currency, SmsImportMethod, Transaction } from "./types";

const MINUTE = 60_000;

export type SmsReview = {
  missingDate: boolean;
  missingTime: boolean;
  missingCurrency: boolean;
  missingBalanceCurrency: boolean;
  missingKind: boolean;
  ambiguousAmount: boolean;
  potentialDuplicate: boolean;
  balanceOnly: boolean;
  clock: string | null;
  confidence: ParsedSms["confidence"];
  accountAmbiguous: boolean;
  ambiguousBalance: boolean;
  availableBalance: number | null;
  availableBalanceCurrency: Currency | null;
  cardSuffix: string | null;
  writtenDate: string | null;
};

export type PreparedSms = { tx: Transaction; review: SmsReview; old: boolean };

export type Intake =
  | { status: "unreadable"; analysis: Exclude<SmsAnalysis, { status: "recognized" }> }
  | { status: "duplicate"; tx: Transaction }
  | (PreparedSms & { status: "old" | "ready"; extra?: PreparedSms[] });

async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const fingerprintField = (field: string, value: string | null) =>
  value ? digest(`dakhl:sms:${field}:${value.toUpperCase()}`) : undefined;

function sameAmount(a: number, aCurrency: Currency, b: number, bCurrency: Currency, legacy = false): boolean {
  const exact = convertMoney(b, bCurrency, aCurrency);
  return exact !== null && (a === exact || (legacy && aCurrency === "IRT" && bCurrency === "IRR" && a === Math.round(exact)));
}

/** A matching ledger record with different text still needs confirmation. */
function isPotentialDuplicate(existing: Transaction, draft: Transaction, parsed: ParsedSms, fallback: Currency) {
  if (!draft.bank || !draft.originalCurrency || !parsed.currency) return false;
  if (parsed.balanceOnly !== (existing.smsBalanceOnly ?? (existing.balance !== null && existing.amount === 0))) return false;
  if (normalizeBankKey(existing.bank, existing.id) !== normalizeBankKey(draft.bank, draft.id)) return false;
  if (draft.accountId && existing.accountId && draft.accountId !== existing.accountId) return false;
  if (draft.smsAccountSuffix && existing.smsAccountSuffix && draft.smsAccountSuffix !== existing.smsAccountSuffix) return false;
  for (const key of ["smsIdentifierFingerprint", "smsReferenceFingerprint", "smsTrackingFingerprint"] as const) {
    if (draft[key] && existing[key] && draft[key] !== existing[key]) return false;
  }
  if (existing.kind !== draft.kind && !parsed.balanceOnly && parsed.kind) return false;
  if (!sameAmount(existing.amount, transactionCurrency(existing, fallback), draft.amount, draft.originalCurrency, existing.source === "legacy")) return false;
  if ((draft.smsReferenceFingerprint && draft.smsReferenceFingerprint === existing.smsReferenceFingerprint) ||
      (draft.smsTrackingFingerprint && draft.smsTrackingFingerprint === existing.smsTrackingFingerprint)) return true;

  const legacy = existing.source === "legacy" || existing.source === undefined;
  if (parsed.dateStated && parsed.timeStated) {
    if (Math.floor((existing.smsAt ?? existing.at) / MINUTE) !== Math.floor(draft.at / MINUTE)) return false;
  } else if (!legacy || existing.balance === null || draft.balance === null) return false;
  if (existing.balance === null || draft.balance === null || !draft.balanceCurrency) return true;
  return sameAmount(existing.balance, existing.balanceCurrency ?? existing.originalCurrency ?? fallback, draft.balance, draft.balanceCurrency, legacy);
}

export function matchSmsAccount(parsed: ParsedSms, accounts: readonly Account[]) {
  if (!parsed.bank || parsed.accountAmbiguous) return undefined;
  const currency = parsed.balanceCurrency ?? parsed.currency;
  const bank = normalizeBankKey(parsed.bank, "");
  const compatible = (account: Account) =>
    normalizeBankKey(account.bank, "") === bank &&
    (!currency || account.currency === currency || (isIranianCurrency(account.currency) && isIranianCurrency(currency)));

  if (parsed.account) {
    const identifier = parsed.accountIdentifier ?? parsed.cardIdentifier;
    const identified = accounts.filter((account) => {
      if (!compatible(account) || !account.identifier) return false;
      const value = normalizeSmsFingerprint(account.identifier).replace(/[\s.-]/g, "");
      if (identifier && identifier === value) return true;
      return /^\d{4}$/.test(value) && value === parsed.account;
    });
    if (identified.length === 1) return identified[0].id;
    if (identified.length > 1) return undefined;
  }

  const sameBank = accounts.filter(compatible);
  return sameBank.length === 1 ? sameBank[0].id : undefined;
}

export async function intakeSms(
  raw: string, currency: Currency, transactions: readonly Transaction[], accounts: readonly Account[] = [], method: SmsImportMethod = "paste",
): Promise<Intake> {
  const byFingerprint = new Map(
    transactions.filter((tx) => tx.smsFingerprint).map((tx) => [tx.smsFingerprint, tx]),
  );
  const candidates = await Promise.all(parseBankSmsBatch(raw).map(async ({ sms, parsed }) => ({
    parsed,
    fingerprint: await digest(normalizeSmsFingerprint(sms)),
  })));
  const prepared: PreparedSms[] = [];
  let duplicate: Transaction | undefined;
  for (const { parsed, fingerprint: smsFingerprint } of candidates) {
    const existing = byFingerprint.get(smsFingerprint);
    if (existing) {
      duplicate ??= existing;
      continue;
    }
    const identity = parsed.accountIdentifier ?? parsed.cardIdentifier;
    const [reference, tracking, identifier] = await Promise.all([
      fingerprintField("reference", parsed.reference),
      fingerprintField("tracking", parsed.tracking),
      fingerprintField("identifier", identity && /^\d{5,}$/.test(identity) ? identity : null),
    ]);
    const originalCurrency = parsed.currency ?? currency;
    const tx: Transaction = {
      id: newId(),
      kind: parsed.balanceOnly ? "transfer" : parsed.kind ?? "expense",
      amount: parsed.amount,
      at: parsed.at ?? 0,
      title: parsed.suggestedTitle || parsed.bank,
      note: "",
      category: parsed.category,
      bank: parsed.bank,
      balance: parsed.balance,
      originalCurrency,
      balanceCurrency: parsed.balance === null ? undefined : parsed.balanceCurrency ?? originalCurrency,
      accountId: matchSmsAccount(parsed, accounts),
      smsAccountSuffix: parsed.account || undefined,
      source: "sms",
      smsImportMethod: method,
      smsFingerprint,
      smsReferenceFingerprint: reference,
      smsTrackingFingerprint: tracking,
      smsIdentifierFingerprint: identifier,
      smsAt: parsed.dateStated && parsed.timeStated ? parsed.at ?? undefined : undefined,
      smsBalanceOnly: parsed.balanceOnly || undefined,
      importedAt: Date.now(),
    };
    const seenTitle = !tx.title ? undefined : transactions.find((item) =>
      item.kind === tx.kind && item.title === tx.title && !item.smsBalanceOnly);
    if (seenTitle) tx.category = seenTitle.category;
    const review: SmsReview = {
      missingDate: !parsed.dateStated,
      missingTime: !parsed.timeStated,
      missingCurrency: parsed.currency === null,
      missingBalanceCurrency: parsed.balance !== null && parsed.balanceCurrency === null,
      missingKind: parsed.kind === null && !parsed.balanceOnly,
      ambiguousAmount: parsed.ambiguousAmount,
      potentialDuplicate: (parsed.balanceOnly || moneyToMinor(tx.amount, originalCurrency) !== null) &&
        transactions.some((item) => isPotentialDuplicate(item, tx, parsed, currency)),
      balanceOnly: parsed.balanceOnly,
      clock: parsed.clock,
      confidence: parsed.confidence,
      accountAmbiguous: parsed.accountAmbiguous,
      ambiguousBalance: parsed.ambiguousBalance,
      availableBalance: parsed.availableBalance,
      availableBalanceCurrency: parsed.availableBalanceCurrency,
      cardSuffix: parsed.cardIdentifier?.replace(/\D/g, "").slice(-4) ?? null,
      writtenDate: parsed.writtenDate,
    };
    const old = parsed.dateStated && parsed.at !== null && dayKey(new Date(parsed.at)) !== todayKey();
    prepared.push({ tx, review, old });
    byFingerprint.set(smsFingerprint, tx);
  }
  const [first, ...extra] = prepared;
  if (first) return { ...first, status: first.old ? "old" : "ready", extra: extra.length ? extra : undefined };
  if (duplicate) return { status: "duplicate", tx: duplicate };
  const analysis = analyzeBankSms(raw);
  return { status: "unreadable", analysis: analysis.status === "recognized"
    ? { status: "unsupported", reason: "missing-fields", bank: analysis.parsed.bank } : analysis };
}
