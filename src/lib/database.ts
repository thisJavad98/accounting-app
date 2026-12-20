import { isKnownCategory, parseFavoriteCategories } from "./categories";
import { clearMigratedCookies, legacyCookies, prepareLegacy, type MigrationIssue } from "./legacy-data";
import { DEFAULT_SETTINGS, ledgerTotals, RecordError, validateAccount, validateHolding, validateRelationships, validateSettings, validateTransaction } from "./records";
import type { PortfolioHolding } from "./portfolio";
import { reportedBalanceKey } from "./inventory";
import type { Account, CategoryId, Currency, Settings, Transaction } from "./types";

export const DB_NAME = "dakhl";
export const DB_VERSION = 2;

export type FinancialData = {
  transactions: Transaction[];
  accounts: Account[];
  holdings: PortfolioHolding[];
  settings: Settings;
};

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
export type DatabaseSnapshot = FinancialData & { migration: MigrationReport | null };
export type RestoreData = Omit<FinancialData, "settings"> & { settings?: Settings };
export type RestoreResult = { added: number; skipped: number; conflicts: number };

const STORES = ["transactions", "accounts", "holdings", "metadata"] as const;
type Store = typeof STORES[number];

export function openDatabase(factory: IDBFactory = indexedDB, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = factory.open(name, DB_VERSION);
    let blocked = false;
    opening.onupgradeneeded = (event) => {
      const db = opening.result;
      if (event.oldVersion < 1) {
        const records = db.createObjectStore("transactions", { keyPath: "id" });
        for (const key of ["at", "kind", "category", "bank", "accountId", "source"]) records.createIndex(key, key);
        records.createIndex("smsFingerprint", "smsFingerprint", { unique: true });
        records.createIndex("receiptFingerprint", "receiptFingerprint", { unique: true });
        db.createObjectStore("accounts", { keyPath: "id" });
        db.createObjectStore("holdings", { keyPath: "id" });
        db.createObjectStore("metadata");
        return;
      }
      const records = opening.transaction!.objectStore("transactions");
      if (!records.indexNames.contains("receiptFingerprint")) {
        records.createIndex("receiptFingerprint", "receiptFingerprint", { unique: true });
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
    const [transactions, accounts, holdings, settings, migration] = await Promise.all([
      all<Transaction>(tx, "transactions"), all<Account>(tx, "accounts"), all<PortfolioHolding>(tx, "holdings"),
      meta<Settings>(tx, "settings"), meta<MigrationReport>(tx, "legacy-migration"),
    ]);
    return { transactions, accounts, holdings, settings: settings ?? DEFAULT_SETTINGS, migration: migration ?? null };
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
          smsImportMethod: previous.smsImportMethod,
          smsReferenceFingerprint: previous.smsReferenceFingerprint,
          smsTrackingFingerprint: previous.smsTrackingFingerprint,
          smsIdentifierFingerprint: previous.smsIdentifierFingerprint,
          smsAccountSuffix: previous.smsAccountSuffix,
          importedAt: previous.importedAt,
          smsAt: previous.smsAt,
          smsBalanceOnly: previous.smsBalanceOnly,
          receiptFingerprint: previous.receiptFingerprint,
          receiptTrackingFingerprint: previous.receiptTrackingFingerprint,
          receiptAccountSuffix: previous.receiptAccountSuffix,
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
      if (record.receiptFingerprint) {
        const other = await result(store.index("receiptFingerprint").getKey(record.receiptFingerprint));
        if (other !== undefined && other !== record.id) throw new RecordError("duplicate");
      }
      await result(store.put(record));
      saved.push(record);
    }
    return saved;
  });
}

export type ReportedBalanceInput = {
  id?: string;
  expectedVersion?: number;
  balance: number;
  balanceCurrency: Currency;
  at: number;
  accountId?: string;
  bank?: string;
  title?: string;
};

function nextUpdatedAt(previous?: Transaction) {
  return Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
}

/** Saves a reported balance without changing income, expense, or transfer amounts. */
export function saveReportedBalance(db: IDBDatabase, input: ReportedBalanceInput, attachedAccount?: Account) {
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
    const previous: Transaction | undefined = input.id ? await result(store.get(input.id)) : undefined;
    if (!previous && input.expectedVersion !== undefined) throw new RecordError("missing");
    if (previous && input.expectedVersion !== undefined && previous.updatedAt !== input.expectedVersion) {
      throw new RecordError("conflict");
    }
    const now = Date.now();
    const accountId = previous && !previous.smsBalanceOnly ? previous.accountId : input.accountId;
    const account = accountId ? accounts.get(accountId) : undefined;
    const record = validateTransaction(previous && !previous.smsBalanceOnly ? {
      ...previous,
      balance: input.balance,
      balanceCurrency: input.balanceCurrency,
      balanceMinor: undefined,
      updatedAt: nextUpdatedAt(previous),
    } : {
      ...(previous ?? {}),
      id: previous?.id ?? input.id,
      kind: "transfer",
      amount: 0,
      originalCurrency: input.balanceCurrency,
      at: input.at,
      title: (input.title ?? previous?.title ?? account?.name ?? "").trim(),
      note: previous?.note ?? "",
      category: previous?.category ?? "other",
      bank: (input.bank ?? previous?.bank ?? account?.bank ?? "").trim(),
      balance: input.balance,
      balanceCurrency: input.balanceCurrency,
      balanceMinor: undefined,
      accountId,
      source: previous?.source ?? "manual",
      smsBalanceOnly: true,
      createdAt: previous?.createdAt ?? now,
      updatedAt: nextUpdatedAt(previous),
    }, settings?.currency ?? DEFAULT_SETTINGS.currency);
    if (!record.id) throw new RecordError("invalid");
    validateRelationships(record, settings ?? DEFAULT_SETTINGS, accounts);
    await result(store.put(record));
    return record;
  });
}

/** Removes the displayed reported balance and the older observations hidden behind the same account row. */
export function clearReportedBalance(db: IDBDatabase, id: string, expectedVersion?: number | null) {
  return run(db, ["transactions", "accounts"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    const [previous, transactions, accounts] = await Promise.all([
      result(store.get(id)) as Promise<Transaction | undefined>,
      all<Transaction>(tx, "transactions"),
      all<Account>(tx, "accounts"),
    ]);
    if (!previous || previous.balance === null) throw new RecordError("missing");
    if (expectedVersion !== undefined && (previous.updatedAt ?? null) !== expectedVersion) {
      throw new RecordError("conflict");
    }
    const key = reportedBalanceKey(previous, accounts);
    const group = key
      ? transactions.filter((record) => record.balance !== null && reportedBalanceKey(record, accounts) === key)
      : [previous];
    const cleared: Transaction[] = [];
    const removedIds: string[] = [];
    for (const record of group) {
      cleared.push(record);
      if (record.smsBalanceOnly) {
        store.delete(record.id);
        removedIds.push(record.id);
        continue;
      }
      const next = validateTransaction({
        ...record,
        balance: null,
        balanceMinor: undefined,
        balanceCurrency: undefined,
        updatedAt: nextUpdatedAt(record),
      });
      await result(store.put(next));
    }
    return { previous: cleared, removedIds };
  });
}

export function deleteRecord(db: IDBDatabase, id: string, expectedVersion?: number | null): Promise<Transaction | undefined> {
  return run(db, ["transactions"], "readwrite", async (tx) => {
    const store = tx.objectStore("transactions");
    const previous: Transaction | undefined = await result(store.get(id));
    if (expectedVersion !== undefined && (!previous || (previous.updatedAt ?? null) !== expectedVersion)) {
      throw new RecordError("conflict");
    }
    store.delete(id);
    return previous;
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
      const duplicateReceipt = record.receiptFingerprint ? await result(txStore.index("receiptFingerprint").getKey(record.receiptFingerprint)) : undefined;
      if (existing) skip(existing, record);
      else if (duplicateSms !== undefined || duplicateReceipt !== undefined) summary.skipped++;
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
    tx.objectStore("metadata").put(settings, "settings");
    return summary;
  });
}

export function isRecordError(error: unknown, code: RecordError["code"]) {
  return error instanceof RecordError && error.code === code;
}

