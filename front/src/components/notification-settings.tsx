"use client";

import { Bell } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { dongFetch } from "@/lib/dong-api";
import {
  DEFAULT_PUSH_PREFERENCES, disablePush, enablePush, lastExpenseDay, pushDeviceToken,
  pushSettings, pushSupported, savePushSettings, syncPush, type PushPreferences,
} from "@/lib/push-client";
import { useAuth } from "./auth-provider";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

const copy = {
  fa: {
    title: "اعلان‌ها", body: "اعلان‌های این دستگاه را برای دریافت پیام‌ها و یادآوری‌ها فعال کنید. در مرورگرهای پشتیبانی‌شده، اعلان با بسته بودن دخل هم می‌رسد.",
    ios: "در آیفون و آیپد، ابتدا دخل را به صفحهٔ اصلی اضافه کنید و از آیکون آن باز کنید، سپس اعلان‌ها را فعال کنید.",
    unsupported: "این مرورگر از اعلان پس‌زمینه پشتیبانی نمی‌کند. در آیفون و آیپد، نسخهٔ نصب‌شدهٔ دخل را از صفحهٔ اصلی باز کنید.",
    unavailable: "سرویس اعلان در حال حاضر آماده نیست. کمی بعد دوباره امتحان کنید.",
    loading: "در حال بررسی اعلان‌ها…", enable: "فعال‌کردن اعلان‌ها", disable: "خاموش‌کردن در این دستگاه", test: "ارسال اعلان آزمایشی",
    enabled: "اعلان‌های این دستگاه فعال است.", off: "اعلان‌های این دستگاه خاموش است.",
    denied: "اجازهٔ اعلان‌ها در تنظیمات مرورگر یا دستگاه بسته است. آن را فعال کنید و دوباره امتحان کنید.",
    error: "تنظیمات اعلان ذخیره نشد. اتصال اینترنت و اجازهٔ اعلان را بررسی کنید و دوباره امتحان کنید.",
    sent: "درخواست اعلان آزمایشی ارسال شد. اعلان‌های دستگاه را بررسی کنید.",
    chat: "پیام‌های جدید گروه", debt: "سهم‌های پرداخت‌نشده و یادآوری تسویه", daily: "یادآوری ثبت خرج روزانه", releases: "نسخه‌ها و امکانات جدید دخل",
    schedule: "یادآوری روزانه و تسویه، حدود ساعت ۲۱ تا ۲۲ به وقت ایران ارسال می‌شود. خبر نسخه‌های جدید روزانه بررسی می‌شود.",
    privacy: "برای یادآوری خرج، فقط تاریخ آخرین ثبت خرج با سرور همگام می‌شود. هنگام ثبت آفلاین، یادآوری ممکن است تا اتصال بعدی ارسال شود.",
    delivery: "دریافت اعلان به اجازهٔ شما، اتصال دستگاه و تنظیمات اعلان و تمرکز آن بستگی دارد.",
    login: "برای اعلان پیام‌ها و بدهی‌های گروه، وارد حساب شوید. یادآوری خرج و خبر نسخه‌ها بدون ورود هم قابل فعال‌کردن است.",
  },
  en: {
    title: "Notifications", body: "Enable notifications on this device for messages and reminders. Supported browsers can receive them while Dakhl is closed.",
    ios: "On iPhone and iPad, add Dakhl to the Home Screen, open its icon, then enable notifications.",
    unsupported: "This browser cannot receive background notifications. On iPhone and iPad, open the installed Dakhl app from the Home Screen.",
    unavailable: "The notification service is currently unavailable. Try again later.",
    loading: "Checking notifications…", enable: "Enable notifications", disable: "Turn off on this device", test: "Send a test notification",
    enabled: "Notifications are enabled on this device.", off: "Notifications are off on this device.",
    denied: "Notifications are blocked in your browser or device settings. Allow them, then try again.",
    error: "Notification settings could not be saved. Check your connection and notification permission, then retry.",
    sent: "Test notification requested. Check your device notifications.",
    chat: "New group messages", debt: "Unpaid shares and settlement reminders", daily: "Daily expense reminder", releases: "Dakhl releases and new features",
    schedule: "Daily expense and settlement reminders are sent around 9–10 pm Iran time. New releases are checked daily.",
    privacy: "Expense reminders sync only the date of your last expense entry. If you log expenses offline, a reminder may arrive before the next connection.",
    delivery: "Delivery depends on permission, device connectivity, and notification and Focus settings.",
    login: "Sign in for group messages and debt alerts. Expense reminders and release alerts can be enabled without signing in.",
  },
};

export function NotificationSettings() {
  const { settings, transactions, notify } = useStore();
  const { user } = useAuth();
  const text = copy[settings.locale];
  const expenseDay = useMemo(() => lastExpenseDay(transactions), [transactions]);
  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [publicKey, setPublicKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [preferences, setPreferences] = useState<PushPreferences>(DEFAULT_PUSH_PREFERENCES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    function refresh() {
      const available = pushSupported();
      setSupported(available);
      setPreferences(pushSettings().preferences);
      if (available) {
        setPermission(Notification.permission);
        setEnabled(pushSettings().enabled && Notification.permission === "granted");
      }
    }
    refresh();
    void dongFetch("/push/config").then((result) => {
      if (alive) { setConfigured(result.configured); setPublicKey(result.publicKey); }
    }).catch(() => { if (alive) setConfigured(false); });
    window.addEventListener("focus", refresh);
    return () => { alive = false; window.removeEventListener("focus", refresh); };
  }, []);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (enabled) await disablePush();
      else await enablePush(settings.locale, expenseDay, publicKey);
      setEnabled(pushSettings().enabled);
      setPermission(Notification.permission);
    } catch (failure) {
      setError(failure instanceof Error && failure.message === "permission_denied" ? text.denied : text.error);
      if (pushSupported()) setPermission(Notification.permission);
    } finally { setBusy(false); }
  }

  async function changePreference(key: keyof PushPreferences, value: boolean) {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    setBusy(true);
    setError("");
    try {
      savePushSettings(true, next);
      await syncPush(settings.locale, expenseDay);
    } catch {
      setPreferences(preferences);
      savePushSettings(true, preferences);
      setError(text.error);
    } finally { setBusy(false); }
  }

  async function test() {
    setBusy(true);
    setError("");
    try {
      await dongFetch("/push/test", { method: "POST", body: JSON.stringify({ deviceToken: pushDeviceToken() }) });
      notify(text.sent);
    } catch { setError(text.error); }
    finally { setBusy(false); }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="notification-settings-title">
      <h2 id="notification-settings-title" className="flex items-center gap-2 font-bold"><Bell size={20} weight="duotone" aria-hidden />{text.title}</h2>
      <p className="text-sm leading-relaxed text-muted">{text.body}</p>
      {supported && <p className="text-sm leading-relaxed text-muted">{text.ios}</p>}
      {!supported ? <p className="text-sm leading-relaxed text-muted">{text.unsupported}</p> : (
        <>
          <p className="text-sm" role="status">{configured === null ? text.loading : enabled ? text.enabled : text.off}</p>
          {configured === false && <p className="text-sm text-muted">{text.unavailable}</p>}
          {permission === "denied" && <p className="text-sm leading-relaxed text-muted">{text.denied}</p>}
          <button type="button" className={enabled ? secondaryButton : primaryButton} disabled={busy || (!enabled && !configured)} onClick={() => void toggle()}>
            {enabled ? text.disable : text.enable}
          </button>
          <fieldset disabled={busy || !enabled} className="flex flex-col divide-y divide-line rounded-2xl bg-sunken px-3 disabled:opacity-50">
            {(["chat", "debt", "daily", "releases"] as const).map((key) => (
              <label key={key} className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-3 text-sm font-medium">
                <span>{text[key]}</span>
                <input type="checkbox" checked={preferences[key]} onChange={(event) => void changePreference(key, event.target.checked)} className="size-5 shrink-0 accent-brand" />
              </label>
            ))}
          </fieldset>
          {enabled && <button type="button" className={secondaryButton} disabled={busy} onClick={() => void test()}>{text.test}</button>}
        </>
      )}
      {!user && <p className="text-sm leading-relaxed text-muted">{text.login}</p>}
      <p className="text-sm leading-relaxed text-muted">{text.schedule}</p>
      <p className="text-xs leading-relaxed text-muted">{text.privacy}</p>
      <p className="text-xs leading-relaxed text-muted">{text.delivery}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </section>
  );
}
