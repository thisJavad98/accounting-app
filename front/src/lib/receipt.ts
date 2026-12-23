import { dayKey, todayKey } from "./dates";
import { newId } from "./format";
import { moneyToMinor } from "./finance";
import type { Account, Currency, Transaction, TxKind } from "./types";

export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_EDGE = 1920;

export type ReceiptStatus = "ok" | "rejected" | "unreadable" | "lowQuality";
export type ReceiptDocumentType = "bank" | "pos" | "invoice" | "unknown";

export type EngineField<T> = {
  value: T | null;
  confidence: number;
  source: string;
};

export type ReceiptItem = { title: string; amount: number };

export type ReceiptExtract = {
  status: ReceiptStatus;
  documentType: ReceiptDocumentType;
  kind: EngineField<TxKind>;
  amount: EngineField<number>;
  currency: EngineField<Currency>;
  date: EngineField<string>;
  time: EngineField<string>;
  merchant: EngineField<string>;
  bank: EngineField<string>;
  cardSuffix: EngineField<string>;
  tracking: EngineField<string>;
  successful: EngineField<boolean>;
  items: ReceiptItem[];
  warnings: string[];
  lines: { text: string; confidence: number }[];
  imageSha256: string | null;
};

export type ReceiptReview = {
  missingDate: boolean;
  missingTime: boolean;
  missingCurrency: boolean;
  missingAmount: boolean;
  ambiguousAmount: boolean;
  potentialDuplicate: boolean;
  failed: boolean;
  lowQuality: boolean;
  items: ReceiptItem[];
  lines: string[];
  cardSuffix: string | null;
  warnings: string[];
};

export type PreparedReceipt = { tx: Transaction; review: ReceiptReview };

export type ReceiptIntake =
  | { status: "engine"; error: string }
  | { status: "lowQuality"; warnings: string[] }
  | { status: "rejected" }
  | { status: "unreadable" }
  | { status: "duplicate"; tx: Transaction }
  | (PreparedReceipt & { status: "ready" | "old" });

const CURRENCIES: Record<string, Currency> = { irr: "IRR", irt: "IRT", usd: "USD", eur: "EUR", IRR: "IRR", IRT: "IRT", USD: "USD", EUR: "EUR" };

async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function field<T>(input: unknown, map: (value: unknown) => T | null): EngineField<T> {
  if (!input || typeof input !== "object") return { value: null, confidence: 0, source: "none" };
  const raw = input as Record<string, unknown>;
  return {
    value: raw.value == null ? null : map(raw.value),
    confidence: typeof raw.confidence === "number" ? raw.confidence : 0,
    source: typeof raw.source === "string" ? raw.source : "none",
  };
}

function asCurrency(value: unknown): Currency | null {
  return typeof value === "string" ? CURRENCIES[value] ?? null : null;
}

function asKind(value: unknown): TxKind | null {
  return value === "expense" || value === "income" || value === "transfer" ? value : null;
}

export function parseReceiptExtract(input: unknown): ReceiptExtract | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const status = raw.status;
  if (status !== "ok" && status !== "rejected" && status !== "unreadable" && status !== "lowQuality") return null;
  const documentType = raw.documentType;
  return {
    status,
    documentType: documentType === "bank" || documentType === "pos" || documentType === "invoice" ? documentType : "unknown",
    kind: field(raw.kind, asKind),
    amount: field(raw.amount, (value) => typeof value === "number" && Number.isFinite(value) ? value : null),
    currency: field(raw.currency, asCurrency),
    date: field(raw.date, (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null),
    time: field(raw.time, (value) => typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : null),
    merchant: field(raw.merchant, (value) => typeof value === "string" && value.trim() ? value.trim() : null),
    bank: field(raw.bank, (value) => typeof value === "string" && value.trim() ? value.trim() : null),
    cardSuffix: field(raw.cardSuffix, (value) => typeof value === "string" && /^\d{4}$/.test(value) ? value : null),
    tracking: field(raw.tracking, (value) => typeof value === "string" && value.trim() ? value.trim() : null),
    successful: field(raw.successful, (value) => typeof value === "boolean" ? value : null),
    items: Array.isArray(raw.items) ? raw.items.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      return typeof row.title === "string" && typeof row.amount === "number" ? [{ title: row.title, amount: row.amount }] : [];
    }) : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((item): item is string => typeof item === "string") : [],
    lines: Array.isArray(raw.lines) ? raw.lines.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      return typeof row.text === "string" ? [{ text: row.text, confidence: typeof row.confidence === "number" ? row.confidence : 0 }] : [];
    }) : [],
    imageSha256: typeof raw.imageSha256 === "string" && /^[a-f0-9]{64}$/.test(raw.imageSha256) ? raw.imageSha256 : null,
  };
}

function timestampFrom(date: string | null, time: string | null): number {
  const day = date ?? todayKey();
  const clock = time ?? "12:00";
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  return new Date(year, month - 1, dayOfMonth, hour, minute, 0, 0).getTime();
}

function similarReceipt(existing: Transaction, draft: Transaction): boolean {
  if (existing.kind !== draft.kind) return false;
  if (existing.amount !== draft.amount || existing.originalCurrency !== draft.originalCurrency) return false;
  if (draft.receiptTrackingFingerprint && existing.receiptTrackingFingerprint === draft.receiptTrackingFingerprint) return true;
  return Math.abs(existing.at - draft.at) <= 60_000 && (!!draft.bank && existing.bank === draft.bank);
}

export async function intakeReceipt(
  extract: ReceiptExtract,
  fallbackCurrency: Currency,
  transactions: Transaction[],
  accounts: Account[],
): Promise<ReceiptIntake> {
  if (extract.status === "lowQuality") return { status: "lowQuality", warnings: extract.warnings };
  if (extract.status === "rejected" || extract.successful.value === false) return { status: "rejected" };
  if (extract.status === "unreadable" && extract.amount.value == null) return { status: "unreadable" };

  const imageHash = extract.imageSha256 ?? await digest(extract.lines.map((line) => line.text).join("\n"));
  const receiptFingerprint = await digest(`dakhl:receipt:${imageHash}`);
  const existingExact = transactions.find((tx) => tx.receiptFingerprint === receiptFingerprint);
  if (existingExact) return { status: "duplicate", tx: existingExact };

  const currency = extract.currency.value;
  const amountValue = extract.amount.value;
  const amountOk = amountValue != null && extract.amount.confidence >= 0.5 && !extract.warnings.includes("ambiguous_amount");
  const amount = amountOk && currency ? amountValue : amountOk ? amountValue : 0;
  const at = timestampFrom(extract.date.value, extract.time.value);
  const kind = extract.kind.value ?? "expense";
  const title = extract.merchant.value || extract.bank.value || "";
  const tracking = extract.tracking.value;
  const tx: Transaction = {
    id: newId(),
    kind,
    amount: amount || 0,
    originalCurrency: currency ?? fallbackCurrency,
    amountMinor: moneyToMinor(amount || 0, currency ?? fallbackCurrency) ?? 0,
    at,
    title,
    note: "",
    category: kind === "income" ? "salary" : "shopping",
    bank: extract.bank.value ?? "",
    balance: null,
    source: "receipt",
    importedAt: Date.now(),
    receiptFingerprint,
    receiptTrackingFingerprint: tracking ? await digest(`dakhl:receipt:tracking:${tracking.toUpperCase()}`) : undefined,
    receiptAccountSuffix: extract.cardSuffix.value ?? undefined,
  };
  if (tx.accountId === undefined) {
    const suffix = extract.cardSuffix.value;
    const match = suffix ? accounts.find((account) => account.identifier?.endsWith(suffix)) : undefined;
    if (match) tx.accountId = match.id;
  }

  const review: ReceiptReview = {
    missingDate: !extract.date.value,
    missingTime: !extract.time.value,
    missingCurrency: !currency,
    missingAmount: !amountOk,
    ambiguousAmount: extract.warnings.includes("ambiguous_amount") || extract.amount.confidence < 0.5,
    potentialDuplicate: transactions.some((item) => similarReceipt(item, tx)),
    failed: false,
    lowQuality: false,
    items: extract.items,
    lines: extract.lines.map((line) => line.text),
    cardSuffix: extract.cardSuffix.value,
    warnings: extract.warnings,
  };
  return { status: extract.date.value && dayKey(new Date(at)) !== todayKey() ? "old" : "ready", tx, review };
}

async function canvasJpeg(bitmap: ImageBitmap, quality: number): Promise<Blob> {
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("jpeg");
  return blob;
}

export async function convertReceiptImage(file: File): Promise<Blob> {
  const type = file.type.toLowerCase();
  const supported = type === "image/jpeg" || type === "image/png" || type === "image/webp";
  if (supported && file.size > 0 && file.size <= MAX_UPLOAD_BYTES) return file;

  const bitmap = await createImageBitmap(file);
  try {
    let quality = 0.88;
    let blob = await canvasJpeg(bitmap, quality);
    while (blob.size > MAX_UPLOAD_BYTES && quality > 0.55) {
      quality -= 0.1;
      blob = await canvasJpeg(bitmap, quality);
    }
    if (blob.size > MAX_RECEIPT_BYTES) throw new Error("too_large");
    return blob;
  } finally {
    bitmap.close();
  }
}
