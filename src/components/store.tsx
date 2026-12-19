"use client";

import { createContext, use, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import { usePathname } from "next/navigation";
import type { RestoreData } from "@/lib/database";
import {
  classifyExpenses, clearLedger, deleteRecord, getDatabase, isRecordError, mergeRestore,
  readDatabase, saveAccount as writeAccount, saveRecords, saveV2Record, deleteV2Record, updateHolding, updatePreferences,
  type DatabaseSnapshot, type RestoreResult,
} from "@/lib/database";
import { FREE_ENTITLEMENT, type Entitlement } from "@/lib/entitlements";
import { refreshEntitlement } from "@/lib/subscription";
import { EMPTY_V2, type V2Collections } from "@/lib/v2-types";
import { dayKey, todayKey, type DayKey } from "@/lib/dates";
import { dictionaries, type Dictionary } from "@/lib/i18n";
import { legacyCookies, readLegacySettings, writeAppearance } from "@/lib/legacy-data";
import { hasSeenOnboarding, ONBOARDING_TOUR_HASH } from "@/lib/onboarding";
import { type PortfolioHolding } from "@/lib/portfolio";
import { consumeSmsHandover, intakeSms, needsClipboardHandover, type PreparedSms } from "@/lib/sms-intake";
import { isCustomCategoryId, newCustomCategoryId, parseFavoriteCategories } from "@/lib/categories";
import { RecordError } from "@/lib/records";
import type { Account, CategoryId, Currency, Locale, Settings, Theme, Transaction, TxKind } from "@/lib/types";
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
  budgets: V2Collections["budgets"];
  goals: V2Collections["goals"];
  goalEvents: V2Collections["goalEvents"];
  recurringRules: V2Collections["recurringRules"];
  scheduledPayments: V2Collections["scheduledPayments"];
  debts: V2Collections["debts"];
  assetLots: V2Collections["assetLots"];
  valuations: V2Collections["valuations"];
  categoryRules: V2Collections["categoryRules"];
  commitments: V2Collections["commitments"];
  entitlement: Entitlement;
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
  saveTransaction: (tx: Transaction, account?: Account) => Promise<boolean>;
  deleteTransaction: (id: string, expectedVersion?: number | null) => Promise<boolean>;
  toggleUnnecessary: (ids: string[], unnecessary?: boolean) => Promise<boolean>;
  saveAccount: (account: Account) => Promise<boolean>;
  saveHolding: (holding: PortfolioHolding) => Promise<boolean>;
  deleteHolding: (id: string) => Promise<boolean>;
  restoreBackup: (data: RestoreData) => Promise<RestoreResult | null>;
  saveBudget: (record: V2Collections["budgets"][number]) => Promise<boolean>;
  saveGoal: (record: V2Collections["goals"][number]) => Promise<boolean>;
  saveGoalEvent: (record: V2Collections["goalEvents"][number]) => Promise<boolean>;
  saveRecurringRule: (record: V2Collections["recurringRules"][number]) => Promise<boolean>;
  saveScheduledPayment: (record: V2Collections["scheduledPayments"][number]) => Promise<boolean>;
  saveDebt: (record: V2Collections["debts"][number]) => Promise<boolean>;
  saveAssetLot: (record: V2Collections["assetLots"][number]) => Promise<boolean>;
  saveValuation: (record: V2Collections["valuations"][number]) => Promise<boolean>;
  saveCategoryRule: (record: V2Collections["categoryRules"][number]) => Promise<boolean>;
  saveCommitment: (record: V2Collections["commitments"][number]) => Promise<boolean>;
  deleteCommitment: (id: string) => Promise<boolean>;
  deleteBudget: (id: string) => Promise<boolean>;
  deleteGoal: (id: string) => Promise<boolean>;
  deleteRecurringRule: (id: string) => Promise<boolean>;
  deleteDebt: (id: string) => Promise<boolean>;
  deleteCategoryRule: (id: string) => Promise<boolean>;
  refreshPlus: () => Promise<void>;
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
  const [entitlement, setEntitlement] = useState<Entitlement>(FREE_ENTITLEMENT);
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
    void refreshEntitlement().then(setEntitlement);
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

  const saveTransaction = useCallback(async (tx: Transaction, account?: Account) => (
    !!await runMutation((db) => saveRecords(db, [tx], account))
  ), [runMutation]);

  const deleteTransaction = useCallback(async (id: string, expectedVersion?: number | null) => {
    const erased = await runMutation((db) => deleteRecord(db, id, expectedVersion));
    if (!erased?.value) return false;
    const record = erased.value;
    setToast({
      id: ++toastId.current,
      message: t.toast.deleted,
      tone: "neutral",
      actionLabel: fa ? "بازگردانی" : "Undo",
      action: () => {
        void runMutation((db) => saveRecords(db, [record], undefined, "undo"))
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
      budgets: snapshot?.budgets ?? EMPTY_V2.budgets,
      goals: snapshot?.goals ?? EMPTY_V2.goals,
      goalEvents: snapshot?.goalEvents ?? EMPTY_V2.goalEvents,
      recurringRules: snapshot?.recurringRules ?? EMPTY_V2.recurringRules,
      scheduledPayments: snapshot?.scheduledPayments ?? EMPTY_V2.scheduledPayments,
      debts: snapshot?.debts ?? EMPTY_V2.debts,
      assetLots: snapshot?.assetLots ?? EMPTY_V2.assetLots,
      valuations: snapshot?.valuations ?? EMPTY_V2.valuations,
      categoryRules: snapshot?.categoryRules ?? EMPTY_V2.categoryRules,
      commitments: snapshot?.commitments ?? EMPTY_V2.commitments,
      entitlement,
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
      restoreBackup: async (data) => (await runMutation((db) => mergeRestore(db, data)))?.value ?? null,
      saveBudget: async (record) => !!await runMutation((db) => saveV2Record(db, "budgets", record)),
      saveGoal: async (record) => !!await runMutation((db) => saveV2Record(db, "goals", record)),
      saveGoalEvent: async (record) => !!await runMutation((db) => saveV2Record(db, "goalEvents", record)),
      saveRecurringRule: async (record) => !!await runMutation((db) => saveV2Record(db, "recurringRules", record)),
      saveScheduledPayment: async (record) => !!await runMutation((db) => saveV2Record(db, "scheduledPayments", record)),
      saveDebt: async (record) => !!await runMutation((db) => saveV2Record(db, "debts", record)),
      saveAssetLot: async (record) => !!await runMutation((db) => saveV2Record(db, "assetLots", record)),
      saveValuation: async (record) => !!await runMutation((db) => saveV2Record(db, "valuations", record)),
      saveCategoryRule: async (record) => !!await runMutation((db) => saveV2Record(db, "categoryRules", record)),
      saveCommitment: async (record) => !!await runMutation((db) => saveV2Record(db, "commitments", record)),
      deleteCommitment: async (id) => !!await runMutation((db) => deleteV2Record(db, "commitments", id)),
      deleteBudget: async (id) => !!await runMutation((db) => deleteV2Record(db, "budgets", id)),
      deleteGoal: async (id) => !!await runMutation((db) => deleteV2Record(db, "goals", id)),
      deleteRecurringRule: async (id) => !!await runMutation((db) => deleteV2Record(db, "recurringRules", id)),
      deleteDebt: async (id) => !!await runMutation((db) => deleteV2Record(db, "debts", id)),
      deleteCategoryRule: async (id) => !!await runMutation((db) => deleteV2Record(db, "categoryRules", id)),
      refreshPlus: async () => { setEntitlement(await refreshEntitlement()); },
      clearTransactions: async () => !!await runMutation(clearLedger),
    };
  }, [
    t, settings, transactions, selectedDay, sheet, toast, categoryReturn, snapshot, notify, dismissToast,
    closeSheet, saveTransaction, deleteTransaction, receiveSms, confirmSms, runMutation, entitlement,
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
