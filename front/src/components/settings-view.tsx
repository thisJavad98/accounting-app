"use client";

import { ShortcutSettingsStatus } from "./sms-ios-guide";
import {
  AppleLogo,
  BookOpen,
  CaretRight,
  Desktop,
  DeviceMobile,
  DownloadSimple,
  FileCsv,
  Moon,
  PiggyBank,
  SignIn,
  SquaresFour,
  Sun,
  Trash,
  UploadSimple,
  type Icon,
} from "@phosphor-icons/react";
import { useRef, useState, useSyncExternalStore } from "react";
import { BackupError, downloadExport, exportBackup, MAX_BACKUP_BYTES, previewBackup, transactionCsv, type BackupPreview } from "@/lib/backup";
import { getDatabase, readClearedLedger, readDatabase, readMigrationRecovery } from "@/lib/database";
import { todayKey } from "@/lib/dates";
import { formatPhoneDisplay } from "@/lib/dong-money";
import { formatNumber } from "@/lib/format";
import {
  getOnline,
  getServiceWorkerReady,
  subscribeOnline,
  subscribeServiceWorkerReady,
} from "@/lib/offline";
import type { Currency, Locale, Theme } from "@/lib/types";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
import { AppLink } from "./app-link";
import { LogoMark } from "./logo";
import { installPrompt } from "./service-worker";
import { useAuth } from "./auth-provider";
import { UserAvatar } from "./user-avatar";
import { SpendingLink } from "./spending-card";
import { NotificationSettings } from "./notification-settings";
import { useStore } from "./store";
import { chipClass, dangerButton, secondaryButton } from "./ui";
import { UpdateAppButton } from "./update-app-button";

const LOCALES: Locale[] = ["fa", "en"];
const CURRENCIES: Currency[] = ["IRT", "IRR", "USD"];
const THEMES: { value: Theme; icon: Icon }[] = [
  { value: "system", icon: Desktop },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">{title}</h2>
      {children}
    </section>
  );
}

const noop = () => () => {};

function SettingsAccountCard() {
  const { user, ready } = useAuth();
  const { t, settings } = useStore();
  if (!ready) {
    return <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />;
  }
  if (!user) {
    return (
      <AppLink
        href="/app/login?next=/app/dong"
        className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
      >
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
          <SignIn size={22} weight="duotone" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{t.auth.loginForDong}</span>
          <span className="text-xs text-muted">{t.auth.loginForDongHint}</span>
        </span>
        <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
      </AppLink>
    );
  }
  return (
    <AppLink
      href="/app/profile"
      aria-label={t.auth.accountAria(user.nickname)}
      className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
    >
      <UserAvatar userId={user.id} hasAvatar={Boolean(user.hasAvatar)} size={40} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-bold">{user.nickname}</span>
        <span className="text-xs text-muted" dir="ltr">{formatPhoneDisplay(user.phone, settings.locale)}</span>
      </span>
      <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
    </AppLink>
  );
}

function InstallCard() {
  const { t } = useStore();
  const prompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.get, () => null);
  const installed = useSyncExternalStore(
    noop,
    () => matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true),
    () => false,
  );
  const ios = useSyncExternalStore(noop, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);
  const online = useSyncExternalStore(subscribeOnline, getOnline, () => true);
  const swReady = useSyncExternalStore(subscribeServiceWorkerReady, getServiceWorkerReady, () => false);

  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-sunken p-4">
      <div className="flex items-start gap-3">
        <LogoMark size={48} className="shrink-0 rounded-xl" alt="دخل" />
        <p className="text-sm leading-relaxed">{installed ? t.settings.installed : t.settings.installBody}</p>
      </div>
      <p className="text-sm leading-relaxed text-muted">
        {swReady ? t.settings.offlineReady : t.settings.offlineNotReady}
        {!online ? ` ${t.settings.offlineNow}` : ""}
      </p>
      {!installed &&
        (prompt ? (
          <button
            type="button"
            onClick={() => void installPrompt.show()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-bold text-on-brand active:scale-[0.98]"
          >
            <DeviceMobile size={18} weight="bold" aria-hidden />
            {t.settings.installButton}
          </button>
        ) : (
          <p className="text-sm leading-relaxed text-muted">{ios ? t.settings.installIos : t.settings.installOther}</p>
        ))}
      <div className="flex flex-col gap-2">
        <p className="text-sm leading-relaxed text-muted">{t.settings.updateAppHint}</p>
        <UpdateAppButton className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-bold text-on-brand active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45" />
      </div>
    </div>
  );
}

export function SettingsView() {
  const {
    t, settings, transactions, accounts, migration, setLocale, setCurrency, setTheme,
    clearTransactions, restoreBackup, notify, openSheet,
  } = useStore();
  const [confirmClear, setConfirmClear] = useState(false);
  const [backup, setBackup] = useState<{ json: string; preview: BackupPreview } | null>(null);
  const [legacyCurrency, setLegacyCurrency] = useState(settings.currency);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const locale = settings.locale;
  const fa = locale === "fa";
  const backupFailure = fa ? "فایل پشتیبان معتبر نیست یا خوانده نشد." : "The backup is invalid or could not be read.";

  async function downloadBackup() {
    try {
      const current = await readDatabase(await getDatabase());
      downloadExport(`dakhl-backup-${todayKey()}.json`, exportBackup(current), "application/json");
    } catch {
      notify(backupFailure, "error");
    }
  }

  function downloadCsv() {
    downloadExport(`dakhl-${todayKey()}.csv`, transactionCsv(transactions, settings, accounts), "text/csv;charset=utf-8");
  }

  async function readBackupFile(file: File) {
    setBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new BackupError("large");
      const json = await file.text();
      setLegacyCurrency(settings.currency);
      setBackup({ json, preview: previewBackup(json, settings.currency) });
    } catch (error) {
      if (error instanceof BackupError && error.code === "large") {
        notify(fa ? "حجم فایل باید کمتر از ۶۴ مگابایت باشد." : "Choose a backup smaller than 64 MB.", "error");
      } else if (error instanceof BackupError && error.code === "unsupported") {
        notify(fa ? "نسخهٔ این فایل پشتیبانی نمی‌شود. یک پشتیبان سازگار از دخل انتخاب کنید." : "This backup version is unsupported. Choose a compatible Dakhl export.", "error");
      } else {
        const detail = error instanceof BackupError && error.detail ? ` (${error.detail})` : "";
        notify(backupFailure + detail, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function applyBackup() {
    if (!backup || busy) return;
    setBusy(true);
    try {
      const summary = await restoreBackup(backup.preview.data);
      if (!summary) return;
      setBackup(null);
      const added = formatNumber(summary.added, locale);
      const skipped = formatNumber(summary.skipped, locale);
      const conflicts = formatNumber(summary.conflicts, locale);
      notify(fa
        ? `${added} رکورد اضافه شد. ${skipped} رکورد موجود حفظ شد (${conflicts} مورد متفاوت).`
        : `Added ${added} records. Kept ${skipped} existing records (${conflicts} with differences).`);
    } finally {
      setBusy(false);
    }
  }

  async function downloadRecovery() {
    try {
      const recovery = await readMigrationRecovery(await getDatabase());
      downloadExport(`dakhl-migration-recovery-${todayKey()}.json`, JSON.stringify({
        app: "dakhl", type: "legacy-recovery", version: 1, migration, recovery,
      }, null, 2), "application/json");
    } catch {
      notify(backupFailure, "error");
    }
  }

  async function recoverCleared() {
    const db = await getDatabase();
    const records = await readClearedLedger(db);
    if (!records.length) {
      notify(fa ? "نسخه‌ای برای بازگردانی موجود نیست." : "There is no cleared ledger to recover.");
      return;
    }
    const current = await readDatabase(db);
    const categoryIds = new Set(current.settings.customCategories.map(({ id }) => id));
    const accountsById = new Set(current.accounts.map(({ id }) => id));
    const unavailable = records.some((tx) =>
      (tx.category.startsWith("c_") && !categoryIds.has(tx.category)) || (tx.accountId && !accountsById.has(tx.accountId)));
    if (unavailable) {
      notify(fa ? "بعضی حساب‌ها یا دسته‌های مرتبط موجود نیستند. بازیابی را از فایل پشتیبان انجام دهید." : "Some linked accounts or categories are missing. Restore from your backup file.", "error");
      return;
    }
    if (await restoreBackup({ transactions: records, accounts: [], holdings: [] })) {
      notify(fa ? "تراکنش‌های حذف‌شده بازگردانی شدند." : "Cleared transactions were restored.");
    }
  }

  return (
    <div className="flex flex-col gap-9 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <h1 className="text-2xl font-black tracking-tight">{t.settings.title}</h1>

      <SettingsAccountCard />
      <SpendingLink />
      <NotificationSettings />

      <div className="flex flex-col gap-2">
        <AppLink
          href="/app/reports"
          className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <PiggyBank size={22} weight="duotone" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{t.nav.reports}</span>
            <span className="text-xs text-muted">{t.settings.reportsHint}</span>
          </span>
          <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
        </AppLink>
        <AppLink
          href="/app/categories"
          className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
        >
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <SquaresFour size={22} weight="duotone" aria-hidden />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{t.nav.categories}</span>
            <span className="text-xs text-muted">{t.settings.categoriesHint}</span>
          </span>
          <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
        </AppLink>
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.currentTarget.focus();
          openSheet({ type: "onboarding" });
        }}
        className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
      >
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
          <BookOpen size={22} weight="duotone" aria-hidden />
        </span>
        <span className="flex-1 font-bold">{t.onboarding.replay}</span>
        <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
      </button>

      <Section title={t.settings.install}>
        <InstallCard />
      </Section>

      <Section title={t.settings.language}>
        <div className="flex gap-2">
          {LOCALES.map((value) => (
            <button
              key={value}
              type="button"
              lang={value}
              aria-pressed={locale === value}
              onClick={() => setLocale(value)}
              className={chipClass(locale === value)}
            >
              {t.languages[value]}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t.settings.theme}>
        <div className="flex gap-2">
          {THEMES.map(({ value, icon: Glyph }) => (
            <button
              key={value}
              type="button"
              aria-pressed={settings.theme === value}
              onClick={() => setTheme(value)}
              className={chipClass(settings.theme === value)}
            >
              <Glyph size={18} weight={settings.theme === value ? "fill" : "regular"} aria-hidden />
              {t.settings.themes[value]}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t.settings.currency}>
        <div className="flex flex-wrap gap-2">
          {CURRENCIES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={settings.currency === value}
              onClick={() => setCurrency(value)}
              className={chipClass(settings.currency === value)}
            >
              {t.currencies[value]}
            </button>
          ))}
        </div>
        <p className="text-sm leading-relaxed text-muted">{t.settings.currencyHelper}</p>
      </Section>

      <Section title={t.settings.smsTitle}>
        <div className="flex flex-col gap-4 rounded-2xl bg-sunken p-4 text-sm leading-relaxed">
          <p className="font-medium">{t.settings.smsAuto}</p>
          <p>{t.settings.smsAndroid}</p>
          <p>{t.settings.smsIos}</p>
          <AppLink
            href="/app/settings/sms-ios"
            className="flex items-center gap-3 rounded-xl bg-surface p-3 active:scale-[0.99]"
          >
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
              <AppleLogo size={22} weight="fill" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-bold">{t.settings.smsIosGuide}</span>
              <span className="text-xs text-muted">{t.settings.smsIosGuideHint}</span>
            </span>
            <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
          </AppLink>
          <ShortcutSettingsStatus />
        </div>
      </Section>

      <Section title={t.settings.storage}>
        <p className="text-sm leading-relaxed text-muted">{fa
          ? "تراکنش‌ها و دارایی‌ها در حافظهٔ همین مرورگر ذخیره می‌شوند. فایل پشتیبان شامل اطلاعات مالی حساس است."
          : "Transactions and assets are stored in this browser. Backup files contain sensitive financial information."}</p>
        <p className="text-sm text-muted">{t.settings.entries(formatNumber(transactions.length, locale))}</p>
        {!!migration?.issues.length && (
          <div role="status" className="flex flex-col items-start gap-2 rounded-2xl bg-brand-soft p-4 text-sm text-brand-ink">
            <p>{fa
              ? "بعضی داده‌های قدیمی به بررسی نیاز دارند. نسخهٔ قابل بازیابی در همین مرورگر نگهداری شده است."
              : "Some legacy data needs review. A recovery copy is available in this browser."}</p>
            <button type="button" className="font-bold underline" onClick={() => void downloadRecovery()}>
              {fa ? "دانلود فایل بازیابی حساس" : "Download sensitive recovery file"}
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void downloadBackup()}
            className={`${secondaryButton} h-12 px-3 text-sm`}
          >
            <DownloadSimple size={18} aria-hidden />
            {t.settings.export}
          </button>
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className={`${secondaryButton} h-12 px-3 text-sm`}>
            <UploadSimple size={18} aria-hidden />
            {t.settings.import}
          </button>
        </div>
        <button
          type="button"
          onClick={downloadCsv}
          disabled={transactions.length === 0}
          className={`${secondaryButton} h-12 px-3 text-sm`}
        >
          <FileCsv size={18} aria-hidden />
          {t.settings.exportCsv}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void readBackupFile(file);
            event.target.value = "";
          }}
        />
        {confirmClear && (
          <div className="flex items-start justify-between gap-3 text-sm text-danger">
            <p>{fa ? "همهٔ تراکنش‌ها پاک شوند؟ آخرین نسخهٔ حذف‌شده در این مرورگر قابل بازیابی است." : "Clear all transactions? The last cleared ledger remains recoverable in this browser."}</p>
            <button type="button" onClick={() => setConfirmClear(false)} className="underline">{t.close}</button>
          </div>
        )}
        <button
          type="button"
          disabled={transactions.length === 0}
          onClick={async () => {
            if (!confirmClear) return setConfirmClear(true);
            if (await clearTransactions()) {
              setConfirmClear(false);
              notify(t.settings.cleared);
            }
          }}
          className={`${dangerButton} h-12 text-sm`}
        >
          <Trash size={18} aria-hidden />
          {t.settings.clear}
        </button>
        <button type="button" className="self-start text-sm font-medium text-brand-ink underline"
          onClick={() => void recoverCleared().catch(() => notify(backupFailure, "error"))}>
          {fa ? "بازگردانی آخرین تراکنش‌های پاک‌شده" : "Recover last cleared transactions"}
        </button>
      </Section>
      <AppLink
        href="/terms"
        className="flex min-h-14 items-center gap-3 rounded-2xl bg-sunken p-3 text-start"
      >
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
          <BookOpen size={22} weight="duotone" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{t.settings.terms}</span>
          <span className="text-xs text-muted">{t.settings.termsHint}</span>
        </span>
        <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
      </AppLink>
      {backup && (
        <Sheet title={fa ? "پیش‌نمایش بازیابی" : "Restore preview"} onClose={() => { if (!busy) setBackup(null); }}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">{fa
              ? "رکوردهای جدید اضافه می‌شوند و رکوردهای موجود حفظ می‌شوند. تنظیمات فایل نسخهٔ ۲ اعمال می‌شود."
              : "New records are merged and existing records are kept. Preferences from version 2 backups are applied."}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt>{fa ? "تراکنش‌ها" : "Transactions"}</dt><dd>{formatNumber(backup.preview.data.transactions.length, locale)}</dd>
              <dt>{fa ? "حساب‌ها" : "Accounts"}</dt><dd>{formatNumber(backup.preview.data.accounts.length, locale)}</dd>
              <dt>{fa ? "دارایی‌ها" : "Assets"}</dt><dd>{formatNumber(backup.preview.data.holdings.length, locale)}</dd>
              <dt>{fa ? "دسته‌های سفارشی" : "Custom categories"}</dt><dd>{formatNumber(backup.preview.data.settings?.customCategories.length ?? 0, locale)}</dd>
            </dl>
            {backup.preview.version === 1 && (
              <label className="flex flex-col gap-2 text-sm">
                {fa ? "ارز ثبت‌شده در پشتیبان قدیمی (برای همهٔ مبالغ)" : "Currency used in the legacy backup (for every amount)"}
                <FieldSelect value={legacyCurrency}
                  onChange={(event) => {
                    const value = event.target.value as Currency;
                    try {
                      setBackup({ ...backup, preview: previewBackup(backup.json, value) });
                      setLegacyCurrency(value);
                    } catch { notify(backupFailure, "error"); }
                  }}>
                  {CURRENCIES.map((currency) => <option key={currency} value={currency}>{t.currencies[currency]}</option>)}
                </FieldSelect>
              </label>
            )}
            <button type="button" disabled={busy} className="rounded-full bg-brand px-5 py-3 font-semibold text-on-brand disabled:opacity-50"
              onClick={() => void applyBackup()}>
              {fa ? "ادغام پشتیبان" : "Merge backup"}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
