"use client";

import { createContext, use, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import { usePathname } from "next/navigation";
import type { RestoreData } from "@/lib/database";
import {
  classifyExpenses, clearLedger, deleteManyTransactions, deleteRecord, deleteTag as eraseTag,
  getDatabase, isRecordError, mergeRestore, readDatabase, saveAccount as writeAccount,
  saveAccountMapping, saveAdjustment, saveBudget, saveBudgetAlertReceipts, saveCategoryMemory, saveContribution, saveGoal,
  saveManyTransactions, saveRecords, saveTag, updateHolding, updatePreferences, deleteBudget as eraseBudget,
  deleteGoal as eraseGoal,
  type DatabaseSnapshot, type RestoreResult,
} from "@/lib/database";
import { rememberCategory } from "@/lib/category-suggest";
import { findDuplicateTag } from "@/lib/tags";
import { dayKey, todayKey, type DayKey } from "@/lib/dates";
import { dictionaries, type Dictionary } from "@/lib/i18n";
import { legacyCookies, readLegacySettings, writeAppearance } from "@/lib/legacy-data";
import { hasSeenOnboarding, ONBOARDING_TOUR_HASH } from "@/lib/onboarding";
import { type PortfolioHolding } from "@/lib/portfolio";
import { consumeSmsHandover, intakeSms, needsClipboardHandover, type PreparedSms } from "@/lib/sms-intake";
import { isCustomCategoryId, newCustomCategoryId, parseFavoriteCategories } from "@/lib/categories";
import { RecordError } from "@/lib/records";
import type {
  Account, AccountMapping, BalanceAdjustment, Budget, CategoryId, CategoryMemory, Currency,
  GoalContribution, Locale, SavingsGoal, Settings, Tag, Theme, Transaction, TxKind,
} from "@/lib/types";
import { AppSkeleton } from "./app-skeleton";

export type TxSheetDraft = {
  kind: TxKind;
  amountText: string;
  title: string;
  note: string;
  unnecessary: boolean;
  fromAccount?: string;
  toAccount?: string;
  currency?: Currency;
  dateText?: string;
  dateLocale?: Locale;
  timeText?: string;
  accountId?: string;
  accountName?: string;
  bank?: string;
  tags?: string[];
  feeText?: string;
};

export type Sheet =
  | { type: "add" }
  | { type: "onboarding" }
  | { type: "feature-tour" }
  | { type: "sms"; text?: string }
  | { type: "paste" }
  | { type: "calendar" }
  | { type: "tx"; id: string | null; kind?: TxKind; category?: CategoryId; draft?: TxSheetDraft }
  | ({ type: "confirm"; old?: boolean; extra?: PreparedSms[] } & PreparedSms)
  | null;

export type CategoryReturn = {
  returnPath: string;
  sheet: Extract<Sheet, { type: "tx" }>;
};

type Toast = {
  id: number;
  message: string;
  tone: "neutral" | "error" | "announce";
  href?: string;
  action?: () => void;
  actionLabel?: string;
};

const AWAY_BEFORE_ASKING = 20_000;
const CHANNEL = "dakhl-data";

type StoreValue = {
  t: Dictionary;
  settings: Settings;
  transactions: Transaction[];
  accounts: Account[];
  holdings: PortfolioHolding[];
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  tags: Tag[];
  adjustments: BalanceAdjustment[];
  categoryMemory: CategoryMemory[];
  accountMappings: AccountMapping[];
  budgetAlertReceipts: string[];
  migration: DatabaseSnapshot["migration"];
  selectedDay: DayKey;
  sheet: Sheet;
  toast: Toast | null;
  categoryReturn: CategoryReturn | null;
  beginCategoryReturn: (value: CategoryReturn) => void;
  finishCategoryReturn: (category: CategoryId) => CategoryReturn | null;
  cancelCategoryReturn: () => CategoryReturn | null;
  setLocale: (locale: Locale) => void;
  setCurrency: (currency: Currency) => void;
  setTheme: (theme: Theme) => void;
  setFavoriteCategories: (favorites: CategoryId[]) => void;
  toggleFavoriteCategory: (category: CategoryId) => void;
  addCustomCategory: (name: string) => Promise<CategoryId | null>;
  renameCustomCategory: (id: CategoryId, name: string) => Promise<boolean>;
  deleteCustomCategory: (id: CategoryId) => Promise<boolean>;
  setSelectedDay: (day: DayKey) => void;
  openSheet: (sheet: Sheet) => void;
  closeSheet: () => void;
  notify: (message: string, tone?: Toast["tone"], href?: string) => void;
  dismissToast: () => void;
  saveTransaction: (tx: Transaction, account?: Account, extras?: { fee?: number | null }) => Promise<boolean>;
  deleteTransaction: (id: string, expectedVersion?: number | null) => Promise<boolean>;
  toggleUnnecessary: (ids: string[], unnecessary?: boolean) => Promise<boolean>;
  saveAccount: (account: Account) => Promise<boolean>;
  saveHolding: (holding: PortfolioHolding) => Promise<boolean>;
  deleteHolding: (id: string) => Promise<boolean>;
  setHideAmounts: (hide: boolean) => void;
  setBudgetAlerts: (enabled: boolean) => void;
  setBrowserNotifications: (enabled: boolean) => void;
  rememberBudgetAlerts: (keys: string[]) => Promise<boolean>;
  saveBudget: (budget: Budget) => Promise<boolean>;
  deleteBudget: (id: string) => Promise<boolean>;
  saveGoal: (goal: SavingsGoal) => Promise<boolean>;
  deleteGoal: (id: string) => Promise<boolean>;
  saveContribution: (row: GoalContribution) => Promise<boolean>;
  saveTag: (tag: Tag) => Promise<boolean>;
  deleteTag: (id: string) => Promise<boolean>;
  saveAdjustment: (row: BalanceAdjustment) => Promise<boolean>;
  saveAccountMapping: (row: AccountMapping) => Promise<boolean>;
  saveTransactions: (rows: Transaction[]) => Promise<boolean>;
  deleteTransactions: (ids: string[]) => Promise<boolean>;
  restoreBackup: (data: RestoreData) => Promise<RestoreResult | null>;
  clearTransactions: () => Promise<boolean>;
  receiveSms: (raw: string) => Promise<boolean>;
  confirmSms: (tx: Transaction) => Promise<boolean>;
  rejectSms: () => void;
};

const StoreContext = createContext<StoreValue | null>(null);
const EMPTY: never[] = [];

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

function advanceSms(current: Sheet): Sheet {
  if (current?.type !== "confirm" || !current.extra?.length) return null;
  const [next, ...extra] = current.extra;
  return { type: "confirm", ...next, extra, old: next.tx.at > 0 && dayKey(new Date(next.tx.at)) !== todayKey() };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  use(browser("Dakhl financial records live in browser IndexedDB."));
  const pathname = usePathname();
  const [appearance] = useState(() => readLegacySettings(legacyCookies(document.cookie)));
  const [snapshot, setSnapshot] = useState<DatabaseSnapshot | null>(null);
  const [failure, setFailure] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DayKey>(todayKey);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [categoryReturn, setCategoryReturn] = useState<CategoryReturn | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);
  const channel = useRef<BroadcastChannel>(null);
  const refreshId = useRef(0);
  const smsBusy = useRef(false);

  const settings = snapshot?.settings ?? appearance;
  const transactions = snapshot?.transactions ?? EMPTY;
  const ready = snapshot !== null;
  const t = dictionaries[settings.locale];
  const fa = settings.locale === "fa";

  const refresh = useCallback(async () => {
    const id = ++refreshId.current;
    try {
      const latest = await readDatabase(await getDatabase());
      if (id === refreshId.current) {
        setSnapshot((previous) => {
          if (!previous) return latest;
          return {
            ...latest,
            transactions: previous.transactions.length === latest.transactions.length &&
              previous.transactions.every((tx, index) => tx.id === latest.transactions[index].id &&
                tx.updatedAt !== undefined && tx.updatedAt === latest.transactions[index].updatedAt)
              ? previous.transactions : latest.transactions,
          };
        });
        setFailure(false);
      }
    } catch {
      if (id === refreshId.current) setFailure(true);
    }
  }, []);

  useEffect(() => {
    const synchronize = () => { void refresh(); };
    synchronize();
    window.addEventListener("focus", synchronize);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel(CHANNEL);
      channel.current.onmessage = synchronize;
    }
    return () => {
      refreshId.current += 1;
      window.removeEventListener("focus", synchronize);
      channel.current?.close();
      channel.current = null;
    };
  }, [refresh]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.locale;
    root.dir = settings.locale === "fa" ? "rtl" : "ltr";
    if (settings.theme === "system") delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    if (ready) writeAppearance({ locale: settings.locale, theme: settings.theme });
  }, [ready, settings.locale, settings.theme]);

  const notify = useCallback((message: string, tone: Toast["tone"] = "neutral", href?: string) => {
    setToast({ id: ++toastId.current, message, tone, href });
  }, []);

  const runMutation = useCallback(async <T,>(action: (db: IDBDatabase) => Promise<T>): Promise<{ value: T } | null> => {
    try {
      const value = await action(await getDatabase());
      channel.current?.postMessage("changed");
      await refresh();
      return { value };
    } catch (error) {
      let message = fa ? "ذخیره انجام نشد. فضای مرورگر را بررسی کنید و دوباره تلاش کنید." : "Save failed. Check browser storage and try again.";
      if (isRecordError(error, "duplicate")) message = t.confirmSms.duplicate;
      else if (isRecordError(error, "conflict") || isRecordError(error, "missing")) {
        message = fa ? "این مورد تغییر کرده است. آن را دوباره باز کنید." : "This record changed. Reopen it and try again.";
        await refresh();
      } else if (error instanceof RecordError) {
        message = fa ? "اطلاعات یا ارتباط این مورد نامعتبر است. ورودی‌ها را بررسی کنید." : "Check the entered values and related account or category.";
      }
      notify(message, "error");
      return null;
    }
  }, [fa, notify, refresh, t.confirmSms.duplicate]);

  const saveTransaction = useCallback(async (tx: Transaction, account?: Account, extras?: { fee?: number | null }) => {
    const saved = !!await runMutation(async (db) => {
      if (tx.kind !== "transfer") return saveRecords(db, [tx], account);
      const transferId = tx.transferId ?? tx.id;
      const transfer = { ...tx, transferId, accountId: tx.accountId ?? tx.fromAccount };
      const existingFee = (snapshot?.transactions ?? []).find((row) => row.transferId === transferId && row.transferFee);
      const records: Transaction[] = [transfer];
      if (extras?.fee && extras.fee > 0) {
        records.push({
          id: existingFee?.id ?? `${transferId}_fee`,
          kind: "expense",
          amount: extras.fee,
          originalCurrency: transfer.originalCurrency,
          at: transfer.at,
          title: transfer.title ? `${transfer.title} · ${fa ? "کارمزد" : "fee"}` : (fa ? "کارمزد انتقال" : "Transfer fee"),
          note: transfer.note,
          category: "bills",
          bank: "",
          balance: null,
          source: existingFee?.source ?? "manual",
          accountId: transfer.fromAccount,
          transferId,
          transferFee: true,
          createdAt: existingFee?.createdAt,
          updatedAt: existingFee?.updatedAt,
        });
      }
      const savedRows = await saveRecords(db, records, account);
      if (existingFee && !(extras?.fee && extras.fee > 0)) await deleteRecord(db, existingFee.id);
      return savedRows;
    });
    if (saved && tx.title && tx.kind !== "transfer") {
      const memory = rememberCategory(snapshot?.categoryMemory ?? [], tx.title, tx.category);
      void runMutation((db) => saveCategoryMemory(db, memory));
    }
    return saved;
  }, [fa, runMutation, snapshot?.categoryMemory, snapshot?.transactions]);

  const deleteTransaction = useCallback(async (id: string, expectedVersion?: number | null) => {
    const erased = await runMutation((db) => deleteRecord(db, id, expectedVersion));
    if (!erased?.value?.length) return false;
    const records = erased.value;
    setToast({
      id: ++toastId.current,
      message: t.toast.deleted,
      tone: "neutral",
      actionLabel: fa ? "بازگردانی" : "Undo",
      action: () => {
        void runMutation((db) => saveRecords(db, records, undefined, "undo"))
          .then((saved) => { if (saved) notify(t.toast.saved); });
      },
    });
    return true;
  }, [fa, notify, runMutation, t.toast]);

  const receiveSms = useCallback(async (raw: string) => {
    if (smsBusy.current) return false;
    smsBusy.current = true;
    try {
      const incoming = await intakeSms(raw, settings.currency, transactions);
      if (incoming.status === "unreadable") return false;
      if (incoming.status === "duplicate") {
        setSelectedDay(dayKey(new Date(incoming.tx.at)));
        setSheet(null);
        notify(t.confirmSms.duplicate);
      } else {
        setSheet({
          type: "confirm", tx: incoming.tx, review: incoming.review,
          extra: incoming.extra, old: incoming.status === "old",
        });
      }
      return true;
    } catch {
      return false;
    } finally {
      smsBusy.current = false;
    }
  }, [notify, settings.currency, t.confirmSms.duplicate, transactions]);

  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const incoming = consumeSmsHandover();
      if (!incoming) return;
      if (incoming.type === "fragment") {
        void receiveSms(incoming.raw).then((opened) => { if (!opened) setSheet({ type: "sms" }); });
      } else {
        setSheet({ type: "paste" });
        if (incoming.type === "legacy-query") notify(fa
          ? "برای ورود امن این پیامک، متن آن را کپی و در دخل بچسبانید. میان‌بر قدیمی را از تنظیمات به‌روز کنید."
          : "Copy this SMS and paste it into Dakhl. Update the old shortcut using the guide in Settings.");
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    const events = ["pageshow", "popstate", "hashchange", "focus"] as const;
    for (const name of events) window.addEventListener(name, check);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setTimeout(check, 0);
    return () => {
      window.clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fa, notify, ready, receiveSms]);

  useEffect(() => {
    if (!ready || !needsClipboardHandover()) return;
    let leftAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leftAt = Date.now();
      else if (leftAt && Date.now() - leftAt > AWAY_BEFORE_ASKING) setSheet((open) => open ?? { type: "paste" });
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [ready]);

  useEffect(() => {
    if (!ready || pathname !== "/app") return;
    const openRequestedTour = () => {
      if (location.hash !== ONBOARDING_TOUR_HASH) return;
      history.replaceState(history.state, "", location.pathname + location.search);
      setSheet((current) => current ?? { type: "feature-tour" });
    };
    const timer = window.setTimeout(openRequestedTour, 0);
    window.addEventListener("hashchange", openRequestedTour);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", openRequestedTour);
    };
  }, [pathname, ready]);

  useEffect(() => {
    if (!ready || pathname !== "/app" || sheet || transactions.length || hasSeenOnboarding()) return;
    const timer = window.setTimeout(() => {
      if (!hasSeenOnboarding() && !smsBusy.current) {
        setSheet((current) => current ?? { type: "onboarding" });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, ready, sheet, transactions.length]);

  const confirmSms = useCallback(async (tx: Transaction) => {
    let duplicate = false;
    const saved = await runMutation(async (db) => {
      try {
        return await saveRecords(db, [tx], undefined, "add");
      } catch (error) {
        if (!isRecordError(error, "duplicate")) throw error;
        duplicate = true;
        return [];
      }
    });
    if (!saved) return false;
    setSelectedDay(dayKey(new Date(tx.at)));
    setSheet((current) => current?.type === "confirm" && current.tx.id === tx.id ? advanceSms(current) : current);
    notify(duplicate ? t.confirmSms.duplicate : t.toast.saved);
    return true;
  }, [notify, runMutation, t]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const dismissToast = useCallback(() => setToast(null), []);

  const value = useMemo<StoreValue>(() => {
    const updateSettings = (update: (current: Settings) => Settings, removedCategory?: CategoryId) =>
      runMutation((db) => updatePreferences(db, update, removedCategory));
    const patchSettings = (partial: Partial<Settings>) =>
      void updateSettings((current) => ({ ...current, ...partial }));
    return {
      t, settings, transactions, selectedDay, sheet, toast, categoryReturn, setSelectedDay, notify, dismissToast,
      accounts: snapshot?.accounts ?? EMPTY, holdings: snapshot?.holdings ?? EMPTY,
      budgets: snapshot?.budgets ?? EMPTY, goals: snapshot?.goals ?? EMPTY,
      contributions: snapshot?.contributions ?? EMPTY, tags: snapshot?.tags ?? EMPTY,
      adjustments: snapshot?.adjustments ?? EMPTY, categoryMemory: snapshot?.categoryMemory ?? EMPTY,
      accountMappings: snapshot?.accountMappings ?? EMPTY, budgetAlertReceipts: snapshot?.budgetAlertReceipts ?? EMPTY,
      migration: snapshot?.migration ?? null,
      openSheet: setSheet, closeSheet, saveTransaction, deleteTransaction, receiveSms, confirmSms,
      rejectSms: () => {
        setSheet(advanceSms);
        notify(t.confirmSms.rejected);
      },
      beginCategoryReturn: (returnTo) => {
        setCategoryReturn(returnTo);
        setSheet(null);
      },
      finishCategoryReturn: (category) => {
        if (!categoryReturn) return null;
        setCategoryReturn(null);
        setSheet({ ...categoryReturn.sheet, category, kind: categoryReturn.sheet.draft?.kind ?? categoryReturn.sheet.kind });
        return categoryReturn;
      },
      cancelCategoryReturn: () => {
        setCategoryReturn(null);
        if (categoryReturn) setSheet(categoryReturn.sheet);
        return categoryReturn;
      },
      setLocale: (locale) => patchSettings({ locale }),
      setTheme: (theme) => patchSettings({ theme }),
      setCurrency: (currency) => patchSettings({ currency }),
      setFavoriteCategories: (favorites) => {
        void updateSettings((current) => ({
          ...current, favoriteCategories: parseFavoriteCategories(favorites.join(","), current.customCategories),
        }));
      },
      toggleFavoriteCategory: (category) => {
        void updateSettings((current) => {
          const favorites = current.favoriteCategories.includes(category)
            ? current.favoriteCategories.filter((id) => id !== category) : [...current.favoriteCategories, category];
          return { ...current, favoriteCategories: parseFavoriteCategories(favorites.join(","), current.customCategories) };
        });
      },
      addCustomCategory: async (name) => {
        const trimmed = name.trim().slice(0, 40);
        if (!trimmed) return null;
        const id = newCustomCategoryId();
        const saved = await updateSettings((current) => {
          if (current.customCategories.some((item) => item.name.localeCompare(trimmed, undefined, { sensitivity: "accent" }) === 0)) {
            throw new RecordError("conflict");
          }
          return {
            ...current,
            customCategories: [...current.customCategories, { id, name: trimmed }],
            favoriteCategories: [...current.favoriteCategories, id],
          };
        });
        return saved ? id : null;
      },
      renameCustomCategory: async (id, name) => {
        const trimmed = name.trim().slice(0, 40);
        if (!isCustomCategoryId(id) || !trimmed) return false;
        return !!await updateSettings((current) => {
          if (!current.customCategories.some((item) => item.id === id)) throw new RecordError("missing");
          return { ...current, customCategories: current.customCategories.map((item) => item.id === id ? { id, name: trimmed } : item) };
        });
      },
      deleteCustomCategory: async (id) => {
        if (!isCustomCategoryId(id)) return false;
        return !!await updateSettings((current) => ({
          ...current,
          customCategories: current.customCategories.filter((item) => item.id !== id),
          favoriteCategories: current.favoriteCategories.filter((favorite) => favorite !== id),
        }), id);
      },
      toggleUnnecessary: async (ids, unnecessary) => !!await runMutation((db) => classifyExpenses(db, ids, unnecessary)),
      saveAccount: async (account) => !!await runMutation((db) => writeAccount(db, account)),
      saveHolding: async (holding) => !!await runMutation((db) => updateHolding(db, holding)),
      deleteHolding: async (id) => !!await runMutation((db) => updateHolding(db, id)),
      setHideAmounts: (hide) => patchSettings({ hideAmounts: hide }),
      setBudgetAlerts: (enabled) => patchSettings({ budgetAlerts: enabled }),
      setBrowserNotifications: (enabled) => patchSettings({ browserNotifications: enabled }),
      rememberBudgetAlerts: async (keys) => !!await runMutation((db) => saveBudgetAlertReceipts(db, keys)),
      saveBudget: async (budget) => !!await runMutation((db) => saveBudget(db, budget)),
      deleteBudget: async (id) => !!await runMutation((db) => eraseBudget(db, id)),
      saveGoal: async (goal) => !!await runMutation((db) => saveGoal(db, goal)),
      deleteGoal: async (id) => !!await runMutation((db) => eraseGoal(db, id)),
      saveContribution: async (row) => !!await runMutation((db) => saveContribution(db, row)),
      saveTag: async (tag) => {
        if (findDuplicateTag(snapshot?.tags ?? [], tag.name, tag.id)) {
          notify(fa ? "این برچسب از قبل وجود دارد." : "That tag already exists.", "error");
          return false;
        }
        return !!await runMutation((db) => saveTag(db, tag));
      },
      deleteTag: async (id) => !!await runMutation((db) => eraseTag(db, id)),
      saveAdjustment: async (row) => !!await runMutation((db) => saveAdjustment(db, row)),
      saveAccountMapping: async (row) => !!await runMutation((db) => saveAccountMapping(db, row)),
      saveTransactions: async (rows) => !!await runMutation((db) => saveManyTransactions(db, rows)),
      deleteTransactions: async (ids) => {
        const erased = await runMutation((db) => deleteManyTransactions(db, ids));
        if (!erased?.value?.length) return false;
        const records = erased.value;
        setToast({
          id: ++toastId.current,
          message: t.toast.deleted,
          tone: "neutral",
          actionLabel: fa ? "بازگردانی" : "Undo",
          action: () => {
            void runMutation((db) => saveRecords(db, records, undefined, "undo"))
              .then((saved) => { if (saved) notify(t.toast.saved); });
          },
        });
        return true;
      },
      restoreBackup: async (data) => (await runMutation((db) => mergeRestore(db, data)))?.value ?? null,
      clearTransactions: async () => !!await runMutation(clearLedger),
    };
  }, [
    t, settings, transactions, selectedDay, sheet, toast, categoryReturn, snapshot, notify, dismissToast,
    closeSheet, saveTransaction, deleteTransaction, receiveSms, confirmSms, runMutation, fa,
  ]);

  if (failure && !ready) {
    return (
      <div role="alert" className="flex flex-col items-start gap-4 p-6">
        <h1 className="text-xl font-bold">{fa ? "دسترسی به داده‌های دخل ممکن نیست" : "Dakhl could not open your data"}</h1>
        <p className="text-sm text-muted">{fa ? "برگه‌های دیگر دخل را ببندید و دوباره تلاش کنید. اگر مرورگر ذخیرهٔ محلی را مسدود کرده، آن را فعال کنید." : "Close any other Dakhl tabs and retry. If your browser blocks local storage, allow it for Dakhl."}</p>
        <button type="button" className="rounded-full bg-brand px-5 py-3 font-semibold text-on-brand" onClick={() => void refresh()}>
          {fa ? "تلاش دوباره" : "Retry"}
        </button>
      </div>
    );
  }
  if (!ready) return <AppSkeleton />;

  return <StoreContext value={value}>{children}</StoreContext>;
}
