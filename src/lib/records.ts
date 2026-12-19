import { DEFAULT_FAVORITE_CATEGORIES, isBuiltinCategory, isCustomCategoryId, isKnownCategory } from "./categories";
import { minorToMoney, moneyToMinor } from "./finance";
import type { PortfolioHolding } from "./portfolio";
import { validateSplits } from "./splits";
import type {
  Account, AccountMapping, AccountType, BalanceAdjustment, Budget, CategoryMemory, Currency,
  GoalContribution, SavingsGoal, Settings, Tag, Transaction,
} from "./types";

export const CURRENCIES = ["IRT", "IRR", "USD", "EUR"] as const;

export const DEFAULT_SETTINGS: Settings = {
  locale: "fa",
  currency: "IRT",
  theme: "system",
  customCategories: [],
  favoriteCategories: [...DEFAULT_FAVORITE_CATEGORIES],
  hideAmounts: false,
  budgetAlerts: true,
  browserNotifications: false,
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
  if (source !== "manual" && source !== "sms" && source !== "legacy") throw new RecordError("invalid");
  if (raw.unnecessary !== undefined && typeof raw.unnecessary !== "boolean") throw new RecordError("invalid");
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
  const smsAccountSuffix = optionalText(raw.smsAccountSuffix, 4);
  if (smsFingerprint !== undefined && (source !== "sms" || !/^[a-f0-9]{64}$/.test(smsFingerprint))) {
    throw new RecordError("invalid");
  }
  if (smsAccountSuffix !== undefined && (source !== "sms" || !/^\d{4}$/.test(smsAccountSuffix))) {
    throw new RecordError("invalid");
  }

  const tx: Transaction = {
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
    smsAccountSuffix,
    smsAt: optionalTimestamp(raw.smsAt),
    smsBalanceOnly: raw.smsBalanceOnly,
    unnecessary: kind === "expense" && raw.unnecessary === true ? true : undefined,
    accountId: optionalText(raw.accountId, 256) || undefined,
    fromAccount: kind === "transfer" ? optionalText(raw.fromAccount, 256) : undefined,
    toAccount: kind === "transfer" ? optionalText(raw.toAccount, 256) : undefined,
    tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.map((id) => text(id, 256, true)))] : undefined,
    splits: Array.isArray(raw.splits) ? raw.splits.map((item) => {
      const split = asObject(item);
      const [splitAmount, splitMinor] = money(split.amount, originalCurrency, split.amountMinor);
      if (splitMinor <= 0) throw new RecordError("invalid");
      return { category: text(split.category, 256, true), amount: splitAmount, amountMinor: splitMinor, note: optionalText(split.note, 1024) };
    }) : undefined,
    transferId: optionalText(raw.transferId, 256) || undefined,
    transferFee: raw.transferFee === true ? true : undefined,
    reference: optionalText(raw.reference, 256) || undefined,
  };
  if (tx.splits?.length) {
    try {
      tx.splits = validateSplits(tx);
    } catch {
      throw new RecordError("invalid");
    }
  }
  return tx;
}

const ACCOUNT_TYPES: AccountType[] = ["bank", "cash", "digital", "other"];

function optionalMask(input: unknown): string | undefined {
  const value = optionalText(input, 32);
  if (!value) return undefined;
  if (!/^[\d*•xX-]{2,32}$/.test(value)) throw new RecordError("invalid");
  return value;
}

export function validateAccount(input: unknown): Account {
  const raw = asObject(input);
  if (!isCurrency(raw.currency)) throw new RecordError("invalid");
  const type = raw.type === undefined ? undefined : raw.type;
  if (type !== undefined && !ACCOUNT_TYPES.includes(type as AccountType)) throw new RecordError("invalid");
  let openingBalance: number | null | undefined;
  let openingBalanceMinor: number | null | undefined;
  if (raw.openingBalance === null) {
    openingBalance = null;
    openingBalanceMinor = null;
  } else if (raw.openingBalance !== undefined) {
    [openingBalance, openingBalanceMinor] = money(raw.openingBalance, raw.currency, raw.openingBalanceMinor);
  }
  return {
    id: text(raw.id, 256, true),
    name: text(raw.name, 256, true),
    bank: text(raw.bank, 256),
    currency: raw.currency,
    identifier: optionalText(raw.identifier, 160) || undefined,
    type: type as AccountType | undefined,
    maskedCard: optionalMask(raw.maskedCard),
    maskedAccount: optionalMask(raw.maskedAccount),
    openingBalance,
    openingBalanceMinor,
    icon: optionalText(raw.icon, 64) || undefined,
    color: optionalText(raw.color, 32) || undefined,
    createdAt: optionalTimestamp(raw.createdAt),
    updatedAt: optionalTimestamp(raw.updatedAt),
    archived: raw.archived === true ? true : undefined,
    notes: optionalText(raw.notes, 16384),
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
  if (raw.hideAmounts !== undefined && typeof raw.hideAmounts !== "boolean") throw new RecordError("invalid");
  if (raw.budgetAlerts !== undefined && typeof raw.budgetAlerts !== "boolean") throw new RecordError("invalid");
  if (raw.browserNotifications !== undefined && typeof raw.browserNotifications !== "boolean") throw new RecordError("invalid");
  return {
    locale, currency, theme, customCategories, favoriteCategories,
    hideAmounts: raw.hideAmounts === true,
    budgetAlerts: raw.budgetAlerts !== false,
    browserNotifications: raw.browserNotifications === true,
  };
}

export function validateRelationships(tx: Transaction, settings: Settings, accounts: ReadonlyMap<string, Account>) {
  if (!isKnownCategory(tx.category, settings.customCategories) ||
      (tx.accountId && !accounts.has(tx.accountId))) {
    throw new RecordError("relationship");
  }
  if (tx.splits?.some((split) => !isKnownCategory(split.category, settings.customCategories))) {
    throw new RecordError("relationship");
  }
  if (tx.kind === "transfer" && !tx.smsBalanceOnly) {
    if (tx.fromAccount && tx.fromAccount === tx.toAccount) throw new RecordError("relationship");
  }
}

export function validateBudget(input: unknown): Budget {
  const raw = asObject(input);
  if (!isCurrency(raw.currency) || (raw.period !== "monthly" && raw.period !== "weekly")) throw new RecordError("invalid");
  const [amount, amountMinor] = money(raw.amount, raw.currency, raw.amountMinor);
  if (amountMinor <= 0) throw new RecordError("invalid");
  const thresholds = Array.isArray(raw.thresholds) ? raw.thresholds.map((value) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new RecordError("invalid");
    return value;
  }) : [50, 80, 100];
  return {
    id: text(raw.id, 256, true),
    name: text(raw.name, 256, true),
    amount,
    amountMinor,
    currency: raw.currency,
    period: raw.period,
    start: text(raw.start, 32, true),
    end: optionalText(raw.end, 32),
    category: optionalText(raw.category, 256) || undefined,
    accountId: optionalText(raw.accountId, 256) || undefined,
    recurring: raw.recurring !== false,
    thresholds,
    archived: raw.archived === true ? true : undefined,
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateGoal(input: unknown): SavingsGoal {
  const raw = asObject(input);
  if (!isCurrency(raw.currency)) throw new RecordError("invalid");
  const kinds = ["emergency", "travel", "vehicle", "home", "education", "investment", "custom"];
  const statuses = ["active", "paused", "completed", "archived"];
  if (!kinds.includes(String(raw.kind)) || !statuses.includes(String(raw.status))) throw new RecordError("invalid");
  const [targetAmount, targetAmountMinor] = money(raw.targetAmount, raw.currency, raw.targetAmountMinor);
  const [startingAmount, startingAmountMinor] = money(raw.startingAmount ?? 0, raw.currency, raw.startingAmountMinor);
  if (targetAmountMinor <= 0 || startingAmountMinor < 0) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    name: text(raw.name, 256, true),
    kind: raw.kind as SavingsGoal["kind"],
    targetAmount,
    targetAmountMinor,
    startingAmount,
    startingAmountMinor,
    currency: raw.currency,
    targetDate: optionalText(raw.targetDate, 32),
    accountId: optionalText(raw.accountId, 256) || undefined,
    icon: optionalText(raw.icon, 64) || undefined,
    color: optionalText(raw.color, 32) || undefined,
    notes: optionalText(raw.notes, 16384),
    status: raw.status as SavingsGoal["status"],
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateContribution(input: unknown): GoalContribution {
  const raw = asObject(input);
  if (!isCurrency(raw.currency) || (raw.mode !== "allocate" && raw.mode !== "transfer")) throw new RecordError("invalid");
  const [amount, amountMinor] = money(raw.amount, raw.currency, raw.amountMinor);
  if (amountMinor === 0) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    goalId: text(raw.goalId, 256, true),
    amount,
    amountMinor,
    currency: raw.currency,
    at: timestamp(raw.at),
    note: optionalText(raw.note, 16384),
    mode: raw.mode,
    transferTxId: optionalText(raw.transferTxId, 256) || undefined,
    createdAt: timestamp(raw.createdAt),
  };
}

export function validateTag(input: unknown): Tag {
  const raw = asObject(input);
  return {
    id: text(raw.id, 256, true),
    name: text(raw.name, 80, true),
    color: optionalText(raw.color, 32) || undefined,
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateAdjustment(input: unknown): BalanceAdjustment {
  const raw = asObject(input);
  if (!isCurrency(raw.currency)) throw new RecordError("invalid");
  const [amount, amountMinor] = money(raw.amount, raw.currency, raw.amountMinor);
  if (amountMinor === 0) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    accountId: text(raw.accountId, 256, true),
    amount,
    amountMinor,
    currency: raw.currency,
    at: timestamp(raw.at),
    note: text(raw.note, 16384),
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateCategoryMemory(input: unknown): CategoryMemory {
  const raw = asObject(input);
  if (typeof raw.count !== "number" || !Number.isSafeInteger(raw.count) || raw.count < 1) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    key: text(raw.key, 160, true),
    category: text(raw.category, 256, true),
    count: raw.count,
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateAccountMapping(input: unknown): AccountMapping {
  const raw = asObject(input);
  const suffix = text(raw.suffix, 4, true);
  if (!/^\d{4}$/.test(suffix)) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    suffix,
    bank: text(raw.bank, 256),
    accountId: text(raw.accountId, 256, true),
    updatedAt: timestamp(raw.updatedAt),
  };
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
