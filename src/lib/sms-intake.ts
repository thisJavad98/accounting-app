import { dayKey, todayKey } from "./dates";
import { newId } from "./format";
import { normalizeSmsFingerprint, parseBankSmsBatch, type ParsedSms } from "./sms-parser";
import type { Currency, Transaction } from "./types";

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
};

export type PreparedSms = { tx: Transaction; review: SmsReview; old: boolean };

export type Intake =
  | { status: "unreadable" }
  | { status: "duplicate"; tx: Transaction }
  | (PreparedSms & { status: "old" | "ready"; extra?: PreparedSms[] });

async function fingerprint(sms: string): Promise<string> {
  const normalized = new TextEncoder().encode(normalizeSmsFingerprint(sms));
  const digest = await crypto.subtle.digest("SHA-256", normalized);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function sameAmount(a: number, aCurrency: Currency, b: number, bCurrency: Currency, legacy = false): boolean {
  if (aCurrency === bCurrency) return a === b;
  if ((aCurrency !== "IRR" && aCurrency !== "IRT") || (bCurrency !== "IRR" && bCurrency !== "IRT")) return false;
  return aCurrency === "IRT" ? a === b / 10 || (legacy && a === Math.round(b / 10)) : a / 10 === b;
}

/** A matching record without an identical SMS fingerprint needs user review. */
function isPotentialDuplicate(existing: Transaction, draft: Transaction, parsed: ParsedSms, fallback: Currency) {
  if (!draft.bank || !draft.originalCurrency || !parsed.currency) return false;
  if (parsed.balanceOnly !== (existing.smsBalanceOnly ?? (existing.balance !== null && existing.amount === 0))) return false;
  const bankKey = (name: string) => normalizeSmsFingerprint(name).replace(/^(?:بانک|bank)\s+|\s+bank$/g, "");
  if (bankKey(existing.bank) !== bankKey(draft.bank)) return false;
  if (draft.smsAccountSuffix && existing.smsAccountSuffix && draft.smsAccountSuffix !== existing.smsAccountSuffix) return false;
  if (existing.kind !== draft.kind && !parsed.balanceOnly) return false;
  const legacy = existing.source === "legacy" || existing.source === undefined;
  if (parsed.dateStated && parsed.timeStated) {
    if (Math.floor((existing.smsAt ?? existing.at) / MINUTE) !== Math.floor(draft.at / MINUTE)) return false;
  } else if (!legacy || existing.balance === null || draft.balance === null) return false;
  if (!sameAmount(existing.amount, existing.originalCurrency ?? fallback, draft.amount, draft.originalCurrency, legacy)) return false;
  if (existing.balance === null || draft.balance === null || !draft.balanceCurrency) return true;
  return sameAmount(existing.balance, existing.balanceCurrency ?? existing.originalCurrency ?? fallback, draft.balance, draft.balanceCurrency, legacy);
}

/** Hashes SMS content locally. Only the derived fields and fingerprint can enter the ledger. */
export async function intakeSms(raw: string, currency: Currency, transactions: Transaction[]): Promise<Intake> {
  const byFingerprint = new Map(
    transactions.filter((tx) => tx.smsFingerprint).map((tx) => [tx.smsFingerprint, tx]),
  );
  const candidates = await Promise.all(parseBankSmsBatch(raw).map(async (item) => ({
    parsed: item.parsed,
    fingerprint: await fingerprint(item.sms),
  })));
  const prepared: PreparedSms[] = [];
  let duplicate: Transaction | undefined;
  for (const { parsed, fingerprint: smsFingerprint } of candidates) {
    const existing = byFingerprint.get(smsFingerprint);
    if (existing) {
      duplicate ??= existing;
      continue;
    }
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
      smsAccountSuffix: parsed.account || undefined,
      source: "sms",
      smsFingerprint,
      smsAt: parsed.dateStated && parsed.timeStated ? parsed.at ?? undefined : undefined,
      smsBalanceOnly: parsed.balanceOnly || undefined,
      importedAt: Date.now(),
    };
    const review: SmsReview = {
      missingDate: !parsed.dateStated,
      missingTime: !parsed.timeStated,
      missingCurrency: parsed.currency === null,
      missingBalanceCurrency: parsed.balance !== null && parsed.balanceCurrency === null,
      missingKind: parsed.kind === null && !parsed.balanceOnly,
      ambiguousAmount: parsed.ambiguousAmount,
      potentialDuplicate: transactions.some((item) => isPotentialDuplicate(item, tx, parsed, currency)),
      balanceOnly: parsed.balanceOnly,
      clock: parsed.clock,
    };
    const old = parsed.dateStated && parsed.at !== null && dayKey(new Date(parsed.at)) !== todayKey();
    prepared.push({ tx, review, old });
    byFingerprint.set(smsFingerprint, tx);
  }
  const [first, ...extra] = prepared;
  if (first) return { ...first, status: first.old ? "old" : "ready", extra: extra.length ? extra : undefined };
  return duplicate ? { status: "duplicate", tx: duplicate } : { status: "unreadable" };
}

export { consumeSmsHandover, needsClipboardHandover } from "./sms-handover";
