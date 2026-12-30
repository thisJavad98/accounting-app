import { DEFAULT_FAVORITE_CATEGORIES, isBuiltinCategory, isCustomCategoryId, isKnownCategory } from "./categories";
import { minorToMoney, moneyToMinor } from "./finance";
import type { PortfolioHolding } from "./portfolio";
import type { Account, Currency, Settings, SpendingPlan, Transaction } from "./types";

export const CURRENCIES = ["IRT", "IRR", "USD", "EUR"] as const;

export const DEFAULT_SETTINGS: Settings = {
  locale: "fa",
  currency: "IRT",
  theme: "system",
  customCategories: [],
  favoriteCategories: [...DEFAULT_FAVORITE_CATEGORIES],
};

export class RecordError extends Error {
  constructor(public readonly code: "invalid" | "relationship" | "duplicate" | "missing" | "conflict") {
    super(code);
  }
}

export function asObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RecordError("invalid");
  return input as Record<string, unknown>;
}

export function isCurrency(input: unknown): input is Currency {
  return CURRENCIES.some((currency) => currency === input);
}

function text(input: unknown, limit: number, required = false): string {
  if (typeof input !== "string" || input.length > limit || (required && !input.trim())) {
    throw new RecordError("invalid");
  }
  return input;
}

function optionalText(input: unknown, limit: number): string | undefined {
  return input === undefined ? undefined : text(input, limit);
}

function timestamp(input: unknown): number {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || !Number.isFinite(new Date(input).getTime())) {
    throw new RecordError("invalid");
  }
  return input;
}

function optionalTimestamp(input: unknown): number | undefined {
  return input === undefined ? undefined : timestamp(input);
}

function money(input: unknown, currency: Currency, supplied: unknown): [number, number] {
  const minor = typeof input === "number" ? moneyToMinor(input, currency) : null;
  if (minor === null || (supplied !== undefined && supplied !== minor)) throw new RecordError("invalid");
  return [minorToMoney(minor, currency), minor];
}

export function validateTransaction(input: unknown, fallbackCurrency?: Currency): Transaction {
  const raw = asObject(input);
  const originalCurrency = raw.originalCurrency ?? fallbackCurrency;
  if (!isCurrency(originalCurrency)) throw new RecordError("invalid");
  const kind = raw.kind;
  if (kind !== "income" && kind !== "expense" && kind !== "transfer") throw new RecordError("invalid");
  const source = raw.source ?? (fallbackCurrency ? "legacy" : undefined);
  if (source !== "manual" && source !== "sms" && source !== "receipt" && source !== "voice" && source !== "legacy") throw new RecordError("invalid");
  if (raw.unnecessary !== undefined && typeof raw.unnecessary !== "boolean") throw new RecordError("invalid");
  if (raw.excludeFromSpendingPlan !== undefined && typeof raw.excludeFromSpendingPlan !== "boolean") throw new RecordError("invalid");
  if (raw.smsBalanceOnly !== undefined && typeof raw.smsBalanceOnly !== "boolean") throw new RecordError("invalid");
  const [amount, amountMinor] = money(raw.amount, originalCurrency, raw.amountMinor);
  if (amountMinor < 0 || (amountMinor === 0 && kind !== "transfer" && source !== "legacy")) {
    throw new RecordError("invalid");
  }
  if (raw.smsBalanceOnly && (kind !== "transfer" || amountMinor !== 0 || raw.balance === null)) {
    throw new RecordError("invalid");
  }

  let balance: number | null = null;
  let balanceMinor: number | undefined;
  let balanceCurrency: Currency | undefined;
  if (raw.balance !== null) {
    const unit = raw.balanceCurrency ?? originalCurrency;
    if (!isCurrency(unit)) throw new RecordError("invalid");
    balanceCurrency = unit;
    [balance, balanceMinor] = money(raw.balance, unit, raw.balanceMinor);
  } else if (raw.balanceMinor !== undefined || raw.balanceCurrency !== undefined) {
    throw new RecordError("invalid");
  }

  const smsFingerprint = optionalText(raw.smsFingerprint, 64);
  const importMethod = raw.smsImportMethod;
  if (importMethod !== undefined && (source !== "sms" ||
    (importMethod !== "paste" && importMethod !== "clipboard" && importMethod !== "shortcut" && importMethod !== "legacy-link"))) {
    throw new RecordError("invalid");
  }
  function smsDigest(input: unknown) {
    const value = optionalText(input, 64);
    if (value !== undefined && (source !== "sms" || !/^[a-f0-9]{64}$/.test(value))) throw new RecordError("invalid");
    return value;
  }
  const smsAccountSuffix = optionalText(raw.smsAccountSuffix, 4);
  if (smsFingerprint !== undefined && (source !== "sms" || !/^[a-f0-9]{64}$/.test(smsFingerprint))) {
    throw new RecordError("invalid");
  }
  if (smsAccountSuffix !== undefined && (source !== "sms" || !/^\d{4}$/.test(smsAccountSuffix))) {
    throw new RecordError("invalid");
  }
  const receiptFingerprint = optionalText(raw.receiptFingerprint, 64);
  const receiptTrackingFingerprint = optionalText(raw.receiptTrackingFingerprint, 64);
  const receiptAccountSuffix = optionalText(raw.receiptAccountSuffix, 4);
  if (receiptFingerprint !== undefined && (source !== "receipt" || !/^[a-f0-9]{64}$/.test(receiptFingerprint))) {
    throw new RecordError("invalid");
  }
  if (receiptTrackingFingerprint !== undefined && (source !== "receipt" || !/^[a-f0-9]{64}$/.test(receiptTrackingFingerprint))) {
    throw new RecordError("invalid");
  }
  if (receiptAccountSuffix !== undefined && (source !== "receipt" || !/^\d{4}$/.test(receiptAccountSuffix))) {
    throw new RecordError("invalid");
  }

  return {
    id: text(raw.id, 256, true),
    kind,
    amount,
    amountMinor,
    originalCurrency,
    at: timestamp(raw.at),
    title: text(raw.title, 4096),
    note: text(raw.note, 16384),
    category: text(raw.category, 256, true),
    bank: text(raw.bank, 256),
    balance,
    balanceMinor,
    balanceCurrency,
    source,
    createdAt: optionalTimestamp(raw.createdAt),
    updatedAt: optionalTimestamp(raw.updatedAt),
    importedAt: optionalTimestamp(raw.importedAt),
    smsFingerprint,
    smsImportMethod: importMethod,
    smsReferenceFingerprint: smsDigest(raw.smsReferenceFingerprint),
    smsTrackingFingerprint: smsDigest(raw.smsTrackingFingerprint),
    smsIdentifierFingerprint: smsDigest(raw.smsIdentifierFingerprint),
    smsAccountSuffix,
    smsAt: optionalTimestamp(raw.smsAt),
    smsBalanceOnly: raw.smsBalanceOnly,
    receiptFingerprint,
    receiptTrackingFingerprint,
    receiptAccountSuffix,
    excludeFromSpendingPlan: kind === "expense" && raw.excludeFromSpendingPlan === true ? true : undefined,
    unnecessary: kind === "expense" && raw.unnecessary === true ? true : undefined,
    accountId: optionalText(raw.accountId, 256) || undefined,
    fromAccount: kind === "transfer" ? optionalText(raw.fromAccount, 256) : undefined,
    toAccount: kind === "transfer" ? optionalText(raw.toAccount, 256) : undefined,
  };
}

export function validateAccount(input: unknown): Account {
  const raw = asObject(input);
  if (!isCurrency(raw.currency)) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    name: text(raw.name, 256, true),
    bank: text(raw.bank, 256),
    currency: raw.currency,
    identifier: optionalText(raw.identifier, 160) || undefined,
  };
}

export function validateHolding(input: unknown, fallbackCurrency?: Currency): PortfolioHolding {
  const raw = asObject(input);
  const { kind, quantity, buyUnitPrice, soot } = raw;
  const currency = raw.currency ?? fallbackCurrency;
  if (!isCurrency(currency) || (kind !== "cash" && kind !== "gold" && kind !== "usd" && kind !== "usdt")) {
    throw new RecordError("invalid");
  }
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity < 0) throw new RecordError("invalid");
  if (buyUnitPrice !== undefined && (typeof buyUnitPrice !== "number" || !Number.isFinite(buyUnitPrice) || buyUnitPrice <= 0)) {
    throw new RecordError("invalid");
  }
  if (soot !== undefined && (kind !== "gold" || typeof soot !== "number" || !Number.isFinite(soot) || soot <= 0)) {
    throw new RecordError("invalid");
  }
  const [costBasis, costBasisMinor] = money(raw.costBasis, currency, raw.costBasisMinor);
  if (costBasisMinor < 0) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    kind,
    quantity,
    costBasis,
    costBasisMinor,
    currency,
    at: timestamp(raw.at),
    buyUnitPrice,
    soot,
    note: optionalText(raw.note, 16384),
  };
}

function validateSpendingPlan(input: unknown): SpendingPlan {
  const { enabled, start, calendar, currency, limitMinor, level, assistant, cat, sound } = asObject(input);
  if (typeof enabled !== "boolean" || typeof assistant !== "boolean" || typeof sound !== "boolean" ||
      typeof start !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
      !Number.isFinite(Date.parse(start)) || new Date(start).toISOString().slice(0, 10) !== start ||
      (calendar !== "fa" && calendar !== "en") || !isCurrency(currency) || currency === "EUR" ||
      typeof limitMinor !== "number" || !Number.isSafeInteger(limitMinor) || limitMinor <= 0 ||
      (currency === "IRT" && limitMinor % 10 !== 0) ||
      (level !== "gentle" && level !== "steady" && level !== "strict") ||
      (cat !== "katayoun" && cat !== "eskandar")) {
    throw new RecordError("invalid");
  }
  return { enabled, start, calendar, currency, limitMinor, level, assistant, cat, sound };
}

export function validateSettings(input: unknown): Settings {
  const raw = asObject(input);
  const { locale, currency, theme } = raw;
  if ((locale !== "fa" && locale !== "en") || !isCurrency(currency) ||
      (theme !== "system" && theme !== "light" && theme !== "dark") ||
      !Array.isArray(raw.customCategories) || !Array.isArray(raw.favoriteCategories)) {
    throw new RecordError("invalid");
  }
  const customCategories = raw.customCategories.map((item) => {
    const category = asObject(item);
    const id = text(category.id, 256, true);
    if (!isCustomCategoryId(id) || isBuiltinCategory(id)) throw new RecordError("invalid");
    return { id, name: text(category.name, 256, true) };
  });
  const favoriteCategories = raw.favoriteCategories.map((id) => text(id, 256, true));
  if (new Set(customCategories.map(({ id }) => id)).size !== customCategories.length ||
      new Set(favoriteCategories).size !== favoriteCategories.length ||
      !favoriteCategories.every((id) => isKnownCategory(id, customCategories))) {
    throw new RecordError("relationship");
  }
  return {
    locale, currency: currency === "EUR" ? "IRT" : currency, theme, customCategories, favoriteCategories,
    ...(raw.spendingPlan !== undefined && { spendingPlan: validateSpendingPlan(raw.spendingPlan) }),
  };
}

export function validateRelationships(tx: Transaction, settings: Settings, accounts: ReadonlyMap<string, Account>) {
  if (!isKnownCategory(tx.category, settings.customCategories) ||
      (tx.accountId && !accounts.has(tx.accountId))) {
    throw new RecordError("relationship");
  }
  if (tx.kind === "transfer" && !tx.smsBalanceOnly) {
    if (tx.fromAccount && tx.fromAccount === tx.toAccount) throw new RecordError("relationship");
  }
}

/** Comparisons use exact integer totals grouped by currency and financial role. */
export function ledgerTotals(transactions: Transaction[], holdings: PortfolioHolding[]): Record<string, string> {
  const totals = new Map<string, bigint>();
  function add(key: string, value: number | undefined) {
    if (value !== undefined) totals.set(key, (totals.get(key) ?? BigInt(0)) + BigInt(value));
  }
  for (const tx of transactions) {
    add(`${tx.originalCurrency}:${tx.kind}`, tx.amountMinor);
    add(`${tx.balanceCurrency}:reported`, tx.balanceMinor);
  }
  for (const holding of holdings) add(`${holding.currency}:cost:${holding.kind}`, holding.costBasisMinor);
  return Object.fromEntries([...totals].sort(([a], [b]) => a.localeCompare(b)).map(([key, total]) => [key, String(total)]));
}
