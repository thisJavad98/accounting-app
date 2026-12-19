import { isKnownCategory, parseFavoriteCategories } from "./categories";
import { clearMigratedCookies, legacyCookies, prepareLegacy, type MigrationIssue } from "./legacy-data";
import {
  DEFAULT_SETTINGS, ledgerTotals, RecordError, validateAccount, validateAccountMapping, validateAdjustment,
  validateBudget, validateCategoryMemory, validateContribution, validateGoal, validateHolding,
  validateRelationships, validateSettings, validateTag, validateTransaction,
} from "./records";
import { migratePlannerData, SCHEMA_MIGRATION_KEY, type PlannerData, type SchemaMigrationReport } from "./migrate-v2";
import type { PortfolioHolding } from "./portfolio";
import type {
  Account, AccountMapping, BalanceAdjustment, Budget, CategoryId, CategoryMemory, GoalContribution,
  SavingsGoal, Settings, Tag, Transaction,
} from "./types";

export const DB_NAME = "dakhl";
export const DB_VERSION = 2;

export type FinancialData = PlannerData;

export type MigrationReport = {
  version: 1;
  completedAt: number;
  transactionCount: number;
  holdingCount: number;
  totals: Record<string, string>;
  issues: MigrationIssue[];
  currencyAssumed: boolean;
};

export type RecoverySnapshot = { capturedAt: number; cookies: Record<string, string> };
export type DatabaseSnapshot = FinancialData & {
  migration: MigrationReport | null;
  schemaMigration: SchemaMigrationReport | null;
  budgetAlertReceipts: string[];
};
export const BUDGET_ALERTS_KEY = "budget-alert-receipts";
export type RestoreData = {
  transactions: Transaction[];
  accounts: Account[];
  holdings: PortfolioHolding[];
  settings?: Settings;
  budgets?: Budget[];
  goals?: SavingsGoal[];
  contributions?: GoalContribution[];
  tags?: Tag[];
  adjustments?: BalanceAdjustment[];
  categoryMemory?: CategoryMemory[];
  accountMappings?: AccountMapping[];
};
export type RestoreResult = { added: number; skipped: number; conflicts: number };

const STORES = [
  "transactions", "accounts", "holdings", "metadata", "budgets", "goals", "contributions",
  "tags", "adjustments", "categoryMemory", "accountMappings",
] as const;
type Store = typeof STORES[number];

function ensureStore(db: IDBDatabase, name: string) {
  if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
}

export function openDatabase(factory: IDBFactory = indexedDB, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = factory.open(name, DB_VERSION);
    let blocked = false;
    opening.onupgradeneeded = (event) => {
      const db = opening.result;
      if (event.oldVersion < 1 || !db.objectStoreNames.contains("transactions")) {
        const records = db.createObjectStore("transactions", { keyPath: "id" });
        for (const key of ["at", "kind", "category", "bank", "accountId", "source"]) records.createIndex(key, key);
        records.createIndex("smsFingerprint", "smsFingerprint", { unique: true });
        db.createObjectStore("accounts", { keyPath: "id" });
        db.createObjectStore("holdings", { keyPath: "id" });
        db.createObjectStore("metadata");
      }
      if (event.oldVersion < 2) {
        for (const name of ["budgets", "goals", "contributions", "tags", "adjustments", "categoryMemory", "accountMappings"]) {
          ensureStore(db, name);
        }
        const records = opening.transaction?.objectStore("transactions");
        if (records && !records.indexNames.contains("transferId")) records.createIndex("transferId", "transferId");
      }
    };
    opening.onblocked = () => {
      blocked = true;
      reject(new DOMException("Close other Dakhl tabs and retry.", "BlockedError"));
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  db: IDBDatabase, stores: readonly Store[], mode: IDBTransactionMode, action: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const tx = mode === "readwrite" ? db.transaction([...stores], mode, { durability: "strict" }) : db.transaction([...stores], mode);
  const completed = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("Database transaction aborted", "AbortError"));
  });
  const executed = action(tx).catch((error: unknown) => {
    try { tx.abort(); } catch { /* An errored IndexedDB request may already have aborted. */ }
    throw error;
  });
  const [value] = await Promise.all([executed, completed]);
  return value;
}

function all<T>(tx: IDBTransaction, name: Store): Promise<T[]> {
  return result(tx.objectStore(name).getAll());
}

function meta<T>(tx: IDBTransaction, key: string): Promise<T | undefined> {
  return result(tx.objectStore("metadata").get(key));
}

function sameRecord(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function migrateLegacy(db: IDBDatabase, cookieHeader: string): Promise<MigrationReport> {
  const cookies = legacyCookies(cookieHeader);
  const legacy = prepareLegacy(cookies);
  const sensitive = Object.entries(cookies).filter(([key]) => key !== "dk_lang" && key !== "dk_theme");
  const digests = Object.fromEntries(await Promise.all(sensitive.map(async ([key, value]) => {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return [key, Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")];
  })));
  return run(db, STORES, "readwrite", async (tx) => {
    const metadata = tx.objectStore("metadata");
    const previous = await meta<MigrationReport>(tx, "legacy-migration");
    if (previous) {
      const seen = await meta<Record<string, string>>(tx, "legacy-digests") ?? {};
      if (!Object.entries(digests).some(([key, hash]) => seen[key] !== hash)) return previous;
      const report = { ...previous, issues: [...previous.issues, { entity: "cookies", reason: "legacy-data-changed" } as const] };
      const recovered = await meta<RecoverySnapshot[]>(tx, "legacy-recovery") ?? [];
      metadata.put([...recovered, { capturedAt: Date.now(), cookies }], "legacy-recovery");
      metadata.put({ ...seen, ...digests }, "legacy-digests");
      metadata.put(report, "legacy-migration");
      return report;
    }

    const settings = validateSettings(legacy.settings);
    for (const record of legacy.transactions) {
      validateRelationships(record, settings, new Map());
      tx.objectStore("transactions").add(record);
    }
    for (const holding of legacy.holdings) tx.objectStore("holdings").add(holding);

    const [transactions, holdings] = await Promise.all([
      all<Transaction>(tx, "transactions"), all<PortfolioHolding>(tx, "holdings"),
    ]);
    const totals = ledgerTotals(legacy.transactions, legacy.holdings);
    const txById = new Map(legacy.transactions.map((record) => [record.id, record]));
    const holdingsById = new Map(legacy.holdings.map((record) => [record.id, record]));
    if (transactions.length !== legacy.transactions.length || holdings.length !== legacy.holdings.length ||
        !sameRecord(totals, ledgerTotals(transactions, holdings)) ||
        transactions.some((row) => !sameRecord(row, txById.get(row.id))) ||
        holdings.some((row) => !sameRecord(row, holdingsById.get(row.id)))) {
      throw new RecordError("conflict");
    }
    const report: MigrationReport = {
      version: 1,
      completedAt: Date.now(),
      transactionCount: transactions.length,
      holdingCount: holdings.length,
      totals,
      issues: legacy.issues,
      currencyAssumed: transactions.length + holdings.length > 0,
    };
    metadata.put(settings, "settings");
    metadata.put(report, "legacy-migration");
    metadata.put(digests, "legacy-digests");
    if (legacy.issues.length) metadata.put([{ capturedAt: Date.now(), cookies }], "legacy-recovery");
    return report;
  });
}

let connection: Promise<IDBDatabase> | undefined;

export function getDatabase(): Promise<IDBDatabase> {
  connection ??= (async () => {
    const db = await openDatabase();
    try {
      const header = document.cookie;
      const report = await migrateLegacy(db, header);
      await migrateSchemaV2(db);
      // Keep the original cookies when any legacy row needed review so the payload stays recoverable.
      if (!report.issues.length) clearMigratedCookies(legacyCookies(header));
      db.addEventListener("close", () => { connection = undefined; });
      db.addEventListener("versionchange", () => { connection = undefined; });
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  })().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export function readDatabase(db: IDBDatabase): Promise<DatabaseSnapshot> {
  return run(db, STORES, "readonly", async (tx) => {
    const [
      transactions, accounts, holdings, settings, migration, schemaMigration,
      budgets, goals, contributions, tags, adjustments, categoryMemory, accountMappings, budgetAlertReceipts,
    ] = await Promise.all([
      all<Transaction>(tx, "transactions"), all<Account>(tx, "accounts"), all<PortfolioHolding>(tx, "holdings"),
      meta<Settings>(tx, "settings"), meta<MigrationReport>(tx, "legacy-migration"),
      meta<SchemaMigrationReport>(tx, SCHEMA_MIGRATION_KEY),
      all<Budget>(tx, "budgets"), all<SavingsGoal>(tx, "goals"), all<GoalContribution>(tx, "contributions"),
      all<Tag>(tx, "tags"), all<BalanceAdjustment>(tx, "adjustments"), all<CategoryMemory>(tx, "categoryMemory"),
      all<AccountMapping>(tx, "accountMappings"), meta<string[]>(tx, BUDGET_ALERTS_KEY),
    ]);
    return {
      transactions, accounts, holdings, settings: settings ?? DEFAULT_SETTINGS,
      migration: migration ?? null, schemaMigration: schemaMigration ?? null,
      budgets, goals, contributions, tags, adjustments, categoryMemory, accountMappings,
      budgetAlertReceipts: Array.isArray(budgetAlertReceipts) ? budgetAlertReceipts : [],
    };
  });
}

export async function migrateSchemaV2(db: IDBDatabase): Promise<SchemaMigrationReport> {
  return run(db, STORES, "readwrite", async (tx) => {
    const previous = await meta<SchemaMigrationReport>(tx, SCHEMA_MIGRATION_KEY);
    const snapshot = {
      transactions: await all<Transaction>(tx, "transactions"),
      accounts: await all<Account>(tx, "accounts"),
      holdings: await all<PortfolioHolding>(tx, "holdings"),
      settings: await meta<Settings>(tx, "settings") ?? DEFAULT_SETTINGS,
      budgets: await all<Budget>(tx, "budgets"),
      goals: await all<SavingsGoal>(tx, "goals"),
      contributions: await all<GoalContribution>(tx, "contributions"),
      tags: await all<Tag>(tx, "tags"),
      adjustments: await all<BalanceAdjustment>(tx, "adjustments"),
      categoryMemory: await all<CategoryMemory>(tx, "categoryMemory"),
      accountMappings: await all<AccountMapping>(tx, "accountMappings"),
    };
    if (previous) return previous;
    const migrated = migratePlannerData(snapshot);
    for (const account of migrated.data.accounts) tx.objectStore("accounts").put(validateAccount(account));
    for (const row of migrated.data.transactions) tx.objectStore("transactions").put(validateTransaction(row));
    for (const tag of migrated.data.tags) tx.objectStore("tags").put(validateTag(tag));
    tx.objectStore("metadata").put(validateSettings(migrated.data.settings), "settings");
    tx.objectStore("metadata").put(migrated.report, SCHEMA_MIGRATION_KEY);
    return migrated.report;
  });
}

async function putRecord<T extends { id: string }>(db: IDBDatabase, store: Store, record: T, validate: (input: unknown) => T) {
  return run(db, [store], "readwrite", async (tx) => {
    const valid = validate(record);
    tx.objectStore(store).put(valid);
    return valid;
  });
}

async function deleteById(db: IDBDatabase, store: Store, id: string) {
  return run(db, [store], "readwrite", async (tx) => {
    tx.objectStore(store).delete(id);
  });
}

export const saveBudget = (db: IDBDatabase, budget: Budget) => putRecord(db, "budgets", budget, validateBudget);
export const deleteBudget = (db: IDBDatabase, id: string) => deleteById(db, "budgets", id);
export const saveGoal = (db: IDBDatabase, goal: SavingsGoal) => putRecord(db, "goals", goal, validateGoal);
export const deleteGoal = (db: IDBDatabase, id: string) => deleteById(db, "goals", id);
export const saveContribution = (db: IDBDatabase, row: GoalContribution) => putRecord(db, "contributions", row, validateContribution);
export const saveTag = (db: IDBDatabase, tag: Tag) => putRecord(db, "tags", tag, validateTag);
export const saveAdjustment = (db: IDBDatabase, row: BalanceAdjustment) => putRecord(db, "adjustments", row, validateAdjustment);
export const saveCategoryMemory = (db: IDBDatabase, row: CategoryMemory) => putRecord(db, "categoryMemory", row, validateCategoryMemory);
export const saveAccountMapping = (db: IDBDatabase, row: AccountMapping) => putRecord(db, "accountMappings", row, validateAccountMapping);

export function deleteTag(db: IDBDatabase, id: string) {
  return run(db, ["tags", "transactions"], "readwrite", async (tx) => {
    tx.objectStore("tags").delete(id);
    const rows = await all<Transaction>(tx, "transactions");
    for (const row of rows) {
      if (!row.tags?.includes(id)) continue;
      tx.objectStore("transactions").put({
        ...row,
        tags: row.tags.filter((tag) => tag !== id),
        updatedAt: Math.max(Date.now(), (row.updatedAt ?? 0) + 1),
      });
    }
  });
}

export function saveManyTransactions(db: IDBDatabase, records: Transaction[]) {
  return saveRecords(db, records);
}

export function saveBudgetAlertReceipts(db: IDBDatabase, keys: string[]) {
  return run(db, ["metadata"], "readwrite", async (tx) => {
    tx.objectStore("metadata").put([...new Set(keys)].slice(-400), BUDGET_ALERTS_KEY);
  });
}

export function saveTransferBundle(db: IDBDatabase, records: Transaction[], attachedAccount?: Account) {
  return saveRecords(db, records, attachedAccount);
}

export function deleteManyTransactions(db: IDBDatabase, ids: string[]) {
  return run(db, ["transactions"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    const removed: Transaction[] = [];
    for (const id of new Set(ids)) {
      const previous: Transaction | undefined = await result(store.get(id));
      if (!previous) continue;
      store.delete(id);
      removed.push(previous);
      if (previous.kind === "transfer" && previous.transferId) {
        const linked: Transaction[] = await result(store.index("transferId").getAll(previous.transferId));
        for (const row of linked) {
          if (removed.some((item) => item.id === row.id)) continue;
          store.delete(row.id);
          removed.push(row);
        }
      }
    }
    return removed;
  });
}

export type TransactionQuery = {
  index?: "at" | "kind" | "category" | "bank" | "accountId" | "source";
  range?: IDBValidKey | IDBKeyRange;
};

export function readTransactions(db: IDBDatabase, query: TransactionQuery = {}): Promise<Transaction[]> {
  return run(db, ["transactions"], "readonly", (tx) => {
    const store = tx.objectStore("transactions");
    return result((query.index ? store.index(query.index) : store).getAll(query.range));
  });
}

export function saveRecords(db: IDBDatabase, records: Transaction[], attachedAccount?: Account, mode: "save" | "add" | "undo" = "save") {
  return run(db, ["transactions", "accounts", "metadata"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    const accountStore = tx.objectStore("accounts");
    const [settings, accountRows] = await Promise.all([meta<Settings>(tx, "settings"), all<Account>(tx, "accounts")]);
    const accounts = new Map(accountRows.map((account) => [account.id, account]));
    if (attachedAccount) {
      const account = validateAccount(attachedAccount);
      const old = accounts.get(account.id);
      if (old && !sameRecord(old, account)) throw new RecordError("conflict");
      accounts.set(account.id, account);
      accountStore.put(account);
    }
    const saved: Transaction[] = [];
    for (const input of records) {
      const previous: Transaction | undefined = await result(store.get(input.id));
      if (previous && mode !== "save") throw new RecordError("duplicate");
      if (mode === "save" && !previous && input.updatedAt !== undefined) throw new RecordError("missing");
      if (mode === "save" && previous && input.updatedAt !== previous.updatedAt) throw new RecordError("conflict");
      const now = Date.now();
      const record = validateTransaction({
        ...input,
        createdAt: previous?.createdAt ?? input.createdAt ?? now,
        updatedAt: Math.max(now, (previous?.updatedAt ?? 0) + 1),
        ...(previous && {
          source: previous.source,
          smsFingerprint: previous.smsFingerprint,
          smsAccountSuffix: previous.smsAccountSuffix,
          importedAt: previous.importedAt,
          smsAt: previous.smsAt,
          smsBalanceOnly: previous.smsBalanceOnly,
          balance: previous.balance,
          balanceMinor: previous.balanceMinor,
          balanceCurrency: previous.balanceCurrency,
        }),
        source: previous?.source ?? input.source ?? "manual",
        originalCurrency: input.originalCurrency ?? previous?.originalCurrency ?? settings?.currency ?? DEFAULT_SETTINGS.currency,
      });
      validateRelationships(record, settings ?? DEFAULT_SETTINGS, accounts);
      if (record.smsFingerprint) {
        const other = await result(store.index("smsFingerprint").getKey(record.smsFingerprint));
        if (other !== undefined && other !== record.id) throw new RecordError("duplicate");
      }
      await result(store.put(record));
      saved.push(record);
    }
    return saved;
  });
}

export function deleteRecord(db: IDBDatabase, id: string, expectedVersion?: number | null): Promise<Transaction[] | undefined> {
  return run(db, ["transactions"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    const previous: Transaction | undefined = await result(store.get(id));
    if (expectedVersion !== undefined && (!previous || (previous.updatedAt ?? null) !== expectedVersion)) {
      throw new RecordError("conflict");
    }
    if (!previous) return undefined;
    const removed = [previous];
    store.delete(id);
    if (previous.kind === "transfer" && previous.transferId) {
      const linked: Transaction[] = await result(store.index("transferId").getAll(previous.transferId));
      for (const row of linked) {
        if (row.id === id) continue;
        store.delete(row.id);
        removed.push(row);
      }
    }
    return removed;
  });
}

export function classifyExpenses(db: IDBDatabase, ids: string[], unnecessary?: boolean) {
  return run(db, ["transactions"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    for (const id of new Set(ids)) {
      const previous: Transaction | undefined = await result(store.get(id));
      if (previous?.kind === "expense") {
        store.put({
          ...previous,
          unnecessary: (unnecessary ?? !previous.unnecessary) || undefined,
          updatedAt: Math.max(Date.now(), (previous.updatedAt ?? 0) + 1),
        });
      }
    }
  });
}

export function updatePreferences(db: IDBDatabase, update: (settings: Settings) => Settings, removedCategory?: CategoryId) {
  return run(db, ["metadata", "transactions"], "readwrite", async (tx) => {
    const current = await meta<Settings>(tx, "settings") ?? DEFAULT_SETTINGS;
    const updated = validateSettings(update(current));
    if (removedCategory) {
      const store = tx.objectStore("transactions");
      const matching: Transaction[] = await result(store.index("category").getAll(removedCategory));
      for (const row of matching) {
        store.put({ ...row, category: "other", updatedAt: Math.max(Date.now(), (row.updatedAt ?? 0) + 1) });
      }
    }
    for (const category of current.customCategories) {
      if (category.id !== removedCategory && !isKnownCategory(category.id, updated.customCategories) &&
          await result(tx.objectStore("transactions").index("category").count(category.id))) {
        throw new RecordError("relationship");
      }
    }
    tx.objectStore("metadata").put(updated, "settings");
    return updated;
  });
}

export function saveAccount(db: IDBDatabase, account: Account) {
  return run(db, ["accounts"], "readwrite", async (tx) => {
    await result(tx.objectStore("accounts").put(validateAccount(account)));
  });
}

export function updateHolding(db: IDBDatabase, input: PortfolioHolding | string) {
  return run(db, ["holdings", "metadata"], "readwrite", async (tx) => {
    const store = tx.objectStore("holdings");
    if (typeof input === "string") {
      store.delete(input);
      return;
    }
    const previous: PortfolioHolding | undefined = await result(store.get(input.id));
    const settings = await meta<Settings>(tx, "settings") ?? DEFAULT_SETTINGS;
    store.put(validateHolding(input, previous?.currency ?? settings.currency));
  });
}

export function readMigrationRecovery(db: IDBDatabase) {
  return run(db, ["metadata"], "readonly", async (tx) => await meta<RecoverySnapshot[]>(tx, "legacy-recovery") ?? []);
}

export function clearLedger(db: IDBDatabase) {
  return run(db, ["transactions", "metadata"], "readwrite", async (tx) => {
    const records = await all<Transaction>(tx, "transactions");
    if (!records.length) return;
    tx.objectStore("metadata").put(records, "ledger-recovery");
    tx.objectStore("transactions").clear();
  });
}

export function readClearedLedger(db: IDBDatabase) {
  return run(db, ["metadata"], "readonly", async (tx) => await meta<Transaction[]>(tx, "ledger-recovery") ?? []);
}

export function mergeRestore(db: IDBDatabase, backup: RestoreData): Promise<RestoreResult> {
  return run(db, STORES, "readwrite", async (tx) => {
    const txStore = tx.objectStore("transactions");
    const assetStore = tx.objectStore("holdings");
    const accountStore = tx.objectStore("accounts");
    const [current, savedAccounts] = await Promise.all([meta<Settings>(tx, "settings"), all<Account>(tx, "accounts")]);
    const previous = current ?? DEFAULT_SETTINGS;
    const incoming = backup.settings ?? previous;
    const categories = new Map(previous.customCategories.map((category) => [category.id, category]));
    for (const category of incoming.customCategories) {
      if (!categories.has(category.id)) categories.set(category.id, category);
    }
    if (!backup.settings) {
      for (const row of backup.transactions) {
        if (row.category.startsWith("c_") && !categories.has(row.category)) {
          categories.set(row.category, { id: row.category, name: row.category });
        }
      }
    }
    const customCategories = [...categories.values()];
    const settings = validateSettings({
      ...incoming, customCategories,
      favoriteCategories: parseFavoriteCategories(incoming.favoriteCategories.join(","), customCategories),
    });
    const accounts = new Map(savedAccounts.map((account) => [account.id, account]));
    const summary: RestoreResult = { added: 0, skipped: 0, conflicts: 0 };
    function skip(existing: unknown, record: unknown) {
      summary.skipped++;
      if (!sameRecord(existing, record)) summary.conflicts++;
    }
    for (const input of backup.accounts) {
      const record = validateAccount(input);
      const existing = accounts.get(record.id);
      if (existing) skip(existing, record);
      else {
        accounts.set(record.id, record);
        accountStore.add(record);
        summary.added++;
      }
    }
    for (const input of backup.transactions) {
      const record = validateTransaction(input);
      validateRelationships(record, settings, accounts);
      const existing: Transaction | undefined = await result(txStore.get(record.id));
      const duplicateSms = record.smsFingerprint ? await result(txStore.index("smsFingerprint").getKey(record.smsFingerprint)) : undefined;
      if (existing) skip(existing, record);
      else if (duplicateSms !== undefined) summary.skipped++;
      else {
        txStore.add(record);
        summary.added++;
      }
    }
    for (const input of backup.holdings) {
      const record = validateHolding(input);
      const existing: PortfolioHolding | undefined = await result(assetStore.get(record.id));
      if (existing) skip(existing, record);
      else {
        assetStore.add(record);
        summary.added++;
      }
    }
    const extra: [Store, unknown[] | undefined, (item: unknown) => { id: string }][] = [
      ["budgets", backup.budgets, validateBudget],
      ["goals", backup.goals, validateGoal],
      ["contributions", backup.contributions, validateContribution],
      ["tags", backup.tags, validateTag],
      ["adjustments", backup.adjustments, validateAdjustment],
      ["categoryMemory", backup.categoryMemory, validateCategoryMemory],
      ["accountMappings", backup.accountMappings, validateAccountMapping],
    ];
    for (const [name, rows, validate] of extra) {
      if (!rows) continue;
      const store = tx.objectStore(name);
      for (const input of rows) {
        const record = validate(input);
        const existing = await result(store.get(record.id));
        if (existing) skip(existing, record);
        else {
          store.add(record);
          summary.added++;
        }
      }
    }
    tx.objectStore("metadata").put(settings, "settings");
    return summary;
  });
}

export function isRecordError(error: unknown, code: RecordError["code"]) {
  return error instanceof RecordError && error.code === code;
}

