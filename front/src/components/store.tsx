"use client";

import { createContext, use, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import { usePathname } from "next/navigation";
import type { RestoreData } from "@/lib/database";
import {
  classifyExpenses, clearLedger, clearReportedBalance, deleteRecord, getDatabase, isRecordError, mergeRestore,
  readDatabase, saveAccount as writeAccount, saveRecords, saveReportedBalance, updateHolding, updatePreferences,
  type DatabaseSnapshot, type ReportedBalanceInput, type RestoreResult,
} from "@/lib/database";
import { dayKey, todayKey, type DayKey } from "@/lib/dates";
import { dictionaries, type Dictionary } from "@/lib/i18n";
import { legacyCookies, readLegacySettings, writeAppearance } from "@/lib/legacy-data";
import { hasSeenOnboarding, ONBOARDING_TOUR_HASH } from "@/lib/onboarding";
import { type PortfolioHolding } from "@/lib/portfolio";
import { intakeSms, type PreparedSms } from "@/lib/sms-intake";
import { intakeReceipt, parseReceiptExtract, type PreparedReceipt } from "@/lib/receipt";
import { consumeSmsHandover } from "@/lib/sms-handover";
import { isStandaloneApp } from "@/lib/standalone";
import { pendingGroupInvite } from "@/lib/group-invite";
import { hasConnectionMarker, testSmsConnection, writeShortcutStatus } from "@/lib/sms/connection";
import { MAX_SMS_LENGTH } from "@/lib/sms-parser";
import { isCustomCategoryId, newCustomCategoryId, parseFavoriteCategories } from "@/lib/categories";
import { countsTowardPlan } from "@/lib/spending";
import { RecordError } from "@/lib/records";
import type { Account, AssistantCat, CategoryId, Currency, Locale, Settings, SpendingPlan, SmsImportMethod, Theme, Transaction, TxKind } from "@/lib/types";
import { AppSplash, splashRemainingMs } from "./app-splash";

export type TxSheetDraft = {
  kind: TxKind;
  amountText: string;
  title: string;
  note: string;
  unnecessary: boolean;
  excludeFromSpendingPlan?: boolean;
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
  | { type: "group-invite"; text?: string; scan?: boolean }
  | { type: "feature-tour" }
  | { type: "sms"; text?: string }
  | { type: "voice" }
  | { type: "receipt" }
  | { type: "paste" }
  | { type: "calendar" }
  | { type: "tx"; id: string | null; kind?: TxKind; category?: CategoryId; draft?: TxSheetDraft }
  | { type: "balance"; id: string | null }
  | ({ type: "confirm"; old?: boolean; extra?: PreparedSms[] } & PreparedSms)
  | ({ type: "confirm-receipt"; old?: boolean } & PreparedReceipt)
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

const CHANNEL = "dakhl-data";

type Preview = { id: number; cat: AssistantCat; line: "hello" | "back" | "bye" };

type StoreValue = {
  preview: Preview | null;
  showCat: (cat: AssistantCat, line: Preview["line"]) => void;
  hideCat: () => void;
  t: Dictionary;
  settings: Settings;
  transactions: Transaction[];
  accounts: Account[];
  holdings: PortfolioHolding[];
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
  saveSpendingPlan: (plan: SpendingPlan) => Promise<boolean>;
  newExpenses: Transaction[];
  finishExpense: (id: string) => void;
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
  saveBalance: (input: ReportedBalanceInput, account?: Account) => Promise<boolean>;
  deleteBalance: (id: string, expectedVersion?: number | null) => Promise<boolean>;
  toggleUnnecessary: (ids: string[], unnecessary?: boolean) => Promise<boolean>;
  saveAccount: (account: Account) => Promise<boolean>;
  saveHolding: (holding: PortfolioHolding) => Promise<boolean>;
  deleteHolding: (id: string) => Promise<boolean>;
  restoreBackup: (data: RestoreData) => Promise<RestoreResult | null>;
  clearTransactions: () => Promise<boolean>;
  receiveSms: (raw: string, method?: SmsImportMethod) => Promise<boolean>;
  confirmSms: (tx: Transaction, account?: Account) => Promise<boolean>;
  rejectSms: () => void;
  receiveReceipt: (image: Blob, filename?: string) => Promise<"ok" | "duplicate" | "engine" | "lowQuality" | "rejected" | "unreadable">;
  confirmReceipt: (tx: Transaction) => Promise<boolean>;
  rejectReceipt: () => void;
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
  const [splashHold, setSplashHold] = useState(true);
  const [selectedDay, setSelectedDay] = useState<DayKey>(todayKey);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [categoryReturn, setCategoryReturn] = useState<CategoryReturn | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastId = useRef(0);
  const channel = useRef<BroadcastChannel>(null);
  const refreshId = useRef(0);
  const smsBusy = useRef(false);
  const pasteOfferDismissed = useRef(false);

  const settings = snapshot?.settings ?? appearance;
  const transactions = snapshot?.transactions ?? EMPTY;
  const accounts = snapshot?.accounts ?? EMPTY;
  const ready = snapshot !== null;
  const t = dictionaries[settings.locale];
  const fa = settings.locale === "fa";

  useEffect(() => {
    const id = window.setTimeout(() => setSplashHold(false), splashRemainingMs());
    return () => window.clearTimeout(id);
  }, []);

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

  // Only explicit, successful inserts should speak. A refresh may also be a
  // restore, an undo, or an update from another tab.
  const previewId = useRef(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const hideCat = useCallback(() => setPreview(null), []);
  const [newExpenses, setNewExpenses] = useState<Transaction[]>([]);
  const finishExpense = useCallback((id: string) => {
    setNewExpenses((queue) => queue.filter((tx) => tx.id !== id));
  }, []);
  const onInsert = useCallback((record?: Transaction) => {
    if (settings.spendingPlan?.enabled && settings.spendingPlan.assistant &&
        record && countsTowardPlan(record)) {
      setPreview(null);
      setNewExpenses((queue) => [...queue, record]);
    }
  }, [settings.spendingPlan]);

  const saveTransaction = useCallback(async (tx: Transaction, account?: Account) => {
    const saved = await runMutation((db) => saveRecords(db, [tx], account));
    if (saved && !transactions.some((row) => row.id === tx.id)) onInsert(saved.value[0]);
    return !!saved;
  }, [onInsert, runMutation, transactions]);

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

  const saveBalance = useCallback(async (input: ReportedBalanceInput, account?: Account) => (
    !!await runMutation((db) => saveReportedBalance(db, input, account))
  ), [runMutation]);

  const deleteBalance = useCallback(async (id: string, expectedVersion?: number | null) => {
    const cleared = await runMutation((db) => clearReportedBalance(db, id, expectedVersion));
    if (!cleared?.value) return false;
    const { previous, removedIds } = cleared.value;
    const removed = new Set(removedIds);
    setToast({
      id: ++toastId.current,
      message: t.toast.deleted,
      tone: "neutral",
      actionLabel: fa ? "بازگردانی" : "Undo",
      action: () => {
        void runMutation(async (db) => {
          const deleted = previous.filter((record) => removed.has(record.id));
          if (deleted.length) await saveRecords(db, deleted, undefined, "undo");
          for (const record of previous) {
            if (removed.has(record.id)) continue;
            await saveReportedBalance(db, {
              id: record.id,
              balance: record.balance ?? 0,
              balanceCurrency: record.balanceCurrency ?? record.originalCurrency ?? settings.currency,
              at: record.at,
              accountId: record.accountId,
              bank: record.bank,
              title: record.title,
            });
          }
        }).then((saved) => { if (saved) notify(t.toast.saved); });
      },
    });
    return true;
  }, [fa, notify, runMutation, settings.currency, t.toast.deleted, t.toast.saved]);

  const receiveSms = useCallback(async (raw: string, method: SmsImportMethod = "paste") => {
    if (smsBusy.current || !raw || raw.length > MAX_SMS_LENGTH) return false;
    if (hasConnectionMarker(raw)) {
      const result = testSmsConnection(raw);
      writeShortcutStatus({ test: result });
      setSheet(null);
      notify(t.smsGuide.results[result]);
      return true;
    }
    smsBusy.current = true;
    try {
      const incoming = await intakeSms(raw, settings.currency, transactions, accounts, method);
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
  }, [accounts, notify, settings.currency, t.confirmSms.duplicate, t.smsGuide.results, transactions]);

  useEffect(() => {
    if (!ready) return;
    const check = (offerStandalonePaste = false) => {
      const incoming = consumeSmsHandover();
      if (incoming) {
        if (incoming.type === "fragment") {
          void receiveSms(incoming.raw, "legacy-link").then((opened) => { if (!opened) setSheet({ type: "sms" }); });
        } else {
          setSheet((current) => current?.type === "confirm" ? current : { type: "paste" });
          if (incoming.type === "legacy-query") notify(t.sms.legacyLink);
          if (incoming.type === "invalid") notify(t.sms.readFailed, "error");
        }
        return;
      }
      // webapp:// opens the installed PWA at its start URL and drops any path.
      // Offer the clipboard read after a tap; iOS will not allow a silent paste.
      if (offerStandalonePaste && isStandaloneApp() && hasSeenOnboarding() &&
          !location.pathname.startsWith("/app/dong/join/") && !location.pathname.startsWith("/app/dong/plus/") &&
          (!pendingGroupInvite() || location.pathname !== "/app") && !pasteOfferDismissed.current) {
        setSheet((current) => current ?? { type: "paste" });
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        pasteOfferDismissed.current = false;
        return;
      }
      check(true);
    };
    const onPageShow = () => check(true);
    const onPassive = () => check(false);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", onPassive);
    window.addEventListener("hashchange", onPassive);
    window.addEventListener("focus", onPassive);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setTimeout(() => check(true), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPassive);
      window.removeEventListener("hashchange", onPassive);
      window.removeEventListener("focus", onPassive);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [notify, ready, receiveSms, t.sms.legacyLink, t.sms.readFailed]);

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
    if (isStandaloneApp() && pendingGroupInvite()) return;
    const timer = window.setTimeout(() => {
      if (!hasSeenOnboarding() && !smsBusy.current) {
        setSheet((current) => current ?? { type: "onboarding" });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname, ready, sheet, transactions.length]);

  const receiveReceipt = useCallback(async (image: Blob, filename = "receipt.jpg") => {
    const body = new FormData();
    body.set("image", image, filename);
    try {
      const response = await fetch("/api/receipts/extract", { method: "POST", body });
      if (response.status === 503) return "engine";
      const payload = parseReceiptExtract(await response.json().catch(() => null));
      if (!payload) return response.ok ? "unreadable" : "engine";
      const incoming = await intakeReceipt(payload, settings.currency, transactions, accounts);
      if (incoming.status === "engine") return "engine";
      if (incoming.status === "lowQuality") return "lowQuality";
      if (incoming.status === "rejected") return "rejected";
      if (incoming.status === "unreadable") return "unreadable";
      if (incoming.status === "duplicate") {
        setSelectedDay(dayKey(new Date(incoming.tx.at)));
        setSheet(null);
        notify(t.receipt.duplicate);
        return "duplicate";
      }
      setSheet({ type: "confirm-receipt", tx: incoming.tx, review: incoming.review, old: incoming.status === "old" });
      return "ok";
    } catch {
      return "engine";
    }
  }, [accounts, notify, settings.currency, t.receipt.duplicate, transactions]);

  const confirmReceipt = useCallback(async (tx: Transaction) => {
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
    onInsert(saved.value[0]);
    setSelectedDay(dayKey(new Date(tx.at)));
    setSheet(null);
    notify(duplicate ? t.confirmReceipt.duplicate : t.toast.saved);
    return true;
  }, [notify, onInsert, runMutation, t]);

  const confirmSms = useCallback(async (tx: Transaction, account?: Account) => {
    let duplicate = false;
    const saved = await runMutation(async (db) => {
      try {
        return await saveRecords(db, [tx], account, "add");
      } catch (error) {
        if (!isRecordError(error, "duplicate")) throw error;
        duplicate = true;
        return [];
      }
    });
    if (!saved) return false;
    onInsert(saved.value[0]);
    setSelectedDay(dayKey(new Date(tx.at)));
    setSheet((current) => current?.type === "confirm" && current.tx.id === tx.id ? advanceSms(current) : current);
    if (!duplicate && tx.smsImportMethod === "shortcut") writeShortcutStatus({ lastImport: Date.now() });
    notify(duplicate ? t.confirmSms.duplicate : t.toast.saved);
    return true;
  }, [notify, onInsert, runMutation, t]);

  const closeSheet = useCallback(() => {
    setSheet((current) => {
      if (current?.type === "paste") pasteOfferDismissed.current = true;
      return null;
    });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const value = useMemo<StoreValue>(() => {
    const updateSettings = (update: (current: Settings) => Settings, removedCategory?: CategoryId) =>
      runMutation((db) => updatePreferences(db, update, removedCategory));
    const patchSettings = (partial: Partial<Settings>) =>
      void updateSettings((current) => ({ ...current, ...partial }));
    return {
      t, settings, transactions, selectedDay, sheet, toast, categoryReturn, setSelectedDay, notify, dismissToast,
      accounts, holdings: snapshot?.holdings ?? EMPTY,
      migration: snapshot?.migration ?? null,
      openSheet: setSheet, closeSheet, saveTransaction, deleteTransaction, saveBalance, deleteBalance, receiveSms, confirmSms, receiveReceipt, confirmReceipt,
      rejectSms: () => {
        setSheet(advanceSms);
        notify(t.confirmSms.rejected);
      },
      rejectReceipt: () => {
        setSheet(null);
        notify(t.confirmReceipt.rejected);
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
      newExpenses, finishExpense, preview, hideCat, showCat: (cat, line) => setPreview({ id: ++previewId.current, cat, line }),
      saveSpendingPlan: async (spendingPlan) => {
        const saved = await updateSettings((current) => ({ ...current, spendingPlan }));
        if (saved && (!spendingPlan.enabled || !spendingPlan.assistant)) setNewExpenses([]);
        return !!saved;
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
      clearTransactions: async () => !!await runMutation(clearLedger),
    };
  }, [accounts, newExpenses, finishExpense, preview, hideCat,
    t, settings, transactions, selectedDay, sheet, toast, categoryReturn, snapshot, notify, dismissToast,
    closeSheet, saveTransaction, deleteTransaction, saveBalance, deleteBalance, receiveSms, confirmSms, receiveReceipt, confirmReceipt, runMutation,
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
  if (!ready || splashHold) return <AppSplash />;

  return <StoreContext value={value}>{children}</StoreContext>;
}
