import { categoryLabel, isBuiltinCategory, isCustomCategoryId } from "./categories";
import type { DatabaseSnapshot, FinancialData, RestoreData } from "./database";
import { dictionaries } from "./i18n";
import { legacyTransaction } from "./legacy-data";
import { asObject, RecordError, validateAccount, validateHolding, validateRelationships, validateSettings, validateTransaction } from "./records";
import type { Account, Currency, Settings, Transaction } from "./types";
import {
  validateAssetLot, validateBudget, validateCategoryRule, validateCommitment, validateDebt, validateGoal, validateGoalEvent,
  validateRecurringRule, validateScheduledPayment, validateValuation,
} from "./v2-records";
import { EMPTY_V2 } from "./v2-types";

export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

export class BackupError extends Error {
  constructor(public readonly code: "unsupported" | "invalid" | "large" | "duplicates", public readonly detail?: string) {
    super(code);
  }
}

export type BackupPreview = { version: 1 | 2 | 3; exportedAt?: string; data: RestoreData };

export function exportBackup(snapshot: Omit<FinancialData, keyof import("./v2-types").V2Collections> & Partial<FinancialData> & Partial<Pick<DatabaseSnapshot, "migration">>, now = new Date()): string {
  return JSON.stringify({
    app: "dakhl",
    version: 3,
    exportedAt: now.toISOString(),
    transactions: snapshot.transactions,
    accounts: snapshot.accounts,
    holdings: snapshot.holdings,
    settings: snapshot.settings,
    budgets: snapshot.budgets ?? [],
    goals: snapshot.goals ?? [],
    goalEvents: snapshot.goalEvents ?? [],
    recurringRules: snapshot.recurringRules ?? [],
    scheduledPayments: snapshot.scheduledPayments ?? [],
    debts: snapshot.debts ?? [],
    assetLots: snapshot.assetLots ?? [],
    valuations: snapshot.valuations ?? [],
    categoryRules: snapshot.categoryRules ?? [],
    commitments: snapshot.commitments ?? [],
    migration: snapshot.migration ?? undefined,
  }, null, 2);
}

function list<T extends { id: string }>(input: unknown, name: string, validate: (item: unknown) => T): T[] {
  if (!Array.isArray(input)) throw new BackupError("invalid", name);
  const seen = new Set<string>();
  return input.map((item, index) => {
    let record: T;
    const label = `${name} #${index + 1}`;
    try {
      record = validate(item);
    } catch {
      throw new BackupError("invalid", label);
    }
    if (seen.has(record.id)) throw new BackupError("duplicates", label);
    seen.add(record.id);
    return record;
  });
}

export function previewBackup(json: string, legacyCurrency: Currency): BackupPreview {
  if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) throw new BackupError("large");
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError("invalid");
  }
  const header = raw && typeof raw === "object" && !Array.isArray(raw) ? asObject(raw) : null;
  if (header?.app !== undefined && header.app !== "dakhl") throw new BackupError("unsupported");
  const version = header?.version ?? 1;
  if (version === 1) {
    const transactions = list(header ? header.transactions : raw, "transactions", (item) => {
      const row = legacyTransaction(item, legacyCurrency);
      if (!isBuiltinCategory(row.category) && !isCustomCategoryId(row.category)) throw new RecordError("invalid");
      if (row.accountId || row.smsFingerprint) throw new RecordError("relationship");
      return row;
    });
    return { version, data: { transactions, holdings: [], accounts: [], ...EMPTY_V2 } };
  }
  if ((version !== 2 && version !== 3) || header?.app !== "dakhl") throw new BackupError("unsupported");
  const exportedAt = header.exportedAt;
  if (typeof exportedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(exportedAt) || !Number.isFinite(Date.parse(exportedAt))) {
    throw new BackupError("invalid", "exportedAt");
  }
  let settings: Settings;
  try {
    settings = validateSettings(header.settings);
  } catch {
    throw new BackupError("invalid", "settings");
  }
  const accounts = list(header.accounts, "accounts", validateAccount);
  const byAccount = new Map(accounts.map((account) => [account.id, account]));
  const holdings = list(header.holdings, "holdings", (item) => validateHolding(item));
  const fingerprints = new Set<string>();
  const transactions = list(header.transactions, "transactions", (item) => {
    const row = validateTransaction(item);
    validateRelationships(row, settings, byAccount);
    return row;
  });
  for (const [index, row] of transactions.entries()) {
    if (!row.smsFingerprint) continue;
    if (fingerprints.has(row.smsFingerprint)) throw new BackupError("duplicates", `transactions #${index + 1}`);
    fingerprints.add(row.smsFingerprint);
  }
  const v2 = version === 3 ? {
    budgets: list(header.budgets ?? [], "budgets", validateBudget),
    goals: list(header.goals ?? [], "goals", validateGoal),
    goalEvents: list(header.goalEvents ?? [], "goalEvents", validateGoalEvent),
    recurringRules: list(header.recurringRules ?? [], "recurringRules", validateRecurringRule),
    scheduledPayments: list(header.scheduledPayments ?? [], "scheduledPayments", validateScheduledPayment),
    debts: list(header.debts ?? [], "debts", validateDebt),
    assetLots: list(header.assetLots ?? [], "assetLots", validateAssetLot),
    valuations: list(header.valuations ?? [], "valuations", validateValuation),
    categoryRules: list(header.categoryRules ?? [], "categoryRules", (item) => validateCategoryRule(item, settings.customCategories)),
    commitments: list(header.commitments ?? [], "commitments", validateCommitment),
  } : EMPTY_V2;
  return { version, exportedAt, data: { settings, accounts, transactions, holdings, ...v2 } };
}

function csvCell(value: string | number): string {
  let safe = String(value);
  // Spreadsheet readers accept whitespace/control prefixes before formula leaders.
  if (typeof value === "string" && (/^[\t\r\n]/.test(safe) || /^[\s\u200b-\u200f\u202a-\u202e\ufeff]*[=+\-@＝＋－＠]/u.test(safe))) {
    safe = "'" + safe;
  }
  return `"${safe.replace(/"/g, '""')}"`;
}

export function transactionCsv(transactions: Transaction[], settings: Settings, accounts: Account[]): string {
  const fa = settings.locale === "fa";
  const t = dictionaries[settings.locale];
  const headers = fa
    ? ["شناسه", "تاریخ و زمان (UTC)", "نوع", "مبلغ", "ارز", "عنوان", "یادداشت", "دسته", "بانک", "حساب", "حساب مبدأ", "حساب مقصد", "ماندهٔ اعلام‌شده", "ارز مانده", "منبع", "ضرورت"]
    : ["ID", "Timestamp (UTC)", "Type", "Amount", "Currency", "Title", "Note", "Category", "Bank", "Account", "From account", "To account", "Reported balance", "Balance currency", "Source", "Necessity"];
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  const accountName = (id?: string) => id ? accountNames.get(id) ?? id : "";
  const rows = transactions.map((tx) => [
    tx.id,
    new Date(tx.at).toISOString(),
    tx.smsBalanceOnly ? (fa ? "ماندهٔ حساب" : "Balance report") : t.form[tx.kind],
    tx.amount,
    tx.originalCurrency ?? settings.currency,
    tx.title,
    tx.note,
    categoryLabel(tx.category, t.categories, settings.customCategories),
    tx.bank,
    accountName(tx.accountId),
    accountName(tx.fromAccount),
    accountName(tx.toAccount),
    tx.balance ?? "",
    tx.balance === null ? "" : tx.balanceCurrency ?? tx.originalCurrency ?? settings.currency,
    tx.source ?? "legacy",
    tx.kind === "expense" ? tx.unnecessary ? (fa ? "غیرضروری" : "Unnecessary") : (fa ? "ضروری" : "Necessary") : "",
  ].map(csvCell).join(","));
  return "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
}

export function downloadExport(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Let mobile browsers start the download before releasing the Blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
