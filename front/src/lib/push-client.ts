import { dongFetch } from "./dong-api";
import { CURRENT_RELEASE_ID } from "./releases";
import type { Locale, Transaction } from "./types";

export type PushPreferences = { chat: boolean; debt: boolean; daily: boolean; releases: boolean };
export const DEFAULT_PUSH_PREFERENCES: PushPreferences = { chat: true, debt: true, daily: true, releases: true };
export const PUSH_SETTINGS_EVENT = "dakhl:push-settings";
const TOKEN_KEY = "dakhl:push-device";
const SETTINGS_KEY = "dakhl:push-settings";

export function pushSupported() {
  return typeof window !== "undefined" && window.isSecureContext && "Notification" in window &&
    "serviceWorker" in navigator && "PushManager" in window;
}

export function pushDeviceToken(create = false): string | null {
  const saved = localStorage.getItem(TOKEN_KEY);
  if (saved || !create) return saved;
  const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
  localStorage.setItem(TOKEN_KEY, token);
  return token;
}

export function pushSettings(): { enabled: boolean; preferences: PushPreferences } {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
    if (stored && Object.keys(DEFAULT_PUSH_PREFERENCES).every((key) => typeof stored.preferences?.[key] === "boolean")) return stored;
  } catch { /* Use defaults if storage is unavailable or invalid. */ }
  return { enabled: false, preferences: { ...DEFAULT_PUSH_PREFERENCES } };
}

export function savePushSettings(enabled: boolean, preferences: PushPreferences) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ enabled, preferences }));
  window.dispatchEvent(new Event(PUSH_SETTINGS_EVENT));
}

export function lastExpenseDay(transactions: Transaction[]) {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
  const today = formatter.format(new Date());
  let latest: string | null = null;
  for (const tx of transactions) {
    if (tx.kind !== "expense") continue;
    const date = formatter.format(new Date(tx.createdAt ?? tx.at));
    if (date <= today && (!latest || date > latest)) latest = date;
  }
  return latest;
}

function applicationKey(value: string) {
  const bytes = atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(bytes, (char) => char.charCodeAt(0));
}

async function pushWorker() {
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("worker_unavailable")), 20000); }),
    ]);
  } finally { clearTimeout(timer!); }
}

async function registerSubscription(subscription: PushSubscription, locale: Locale, expenseDay: string | null, preferences: PushPreferences) {
  const config = {
    deviceToken: pushDeviceToken(true), locale,
    preferences, lastExpenseDay: expenseDay, releaseId: CURRENT_RELEASE_ID,
  };
  await dongFetch("/push/subscription", { method: "POST", body: JSON.stringify({ ...config, subscription: subscription.toJSON() }) });
  const registration = await navigator.serviceWorker.getRegistration();
  registration?.active?.postMessage({ type: "PUSH_SETTINGS", config });
}

export async function enablePush(locale: Locale, expenseDay: string | null, publicKey: string) {
  const previousToken = pushDeviceToken();
  pushDeviceToken(true);
  // Permission must be requested directly from the user's button press on iOS.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("permission_denied");
  const registration = await pushWorker();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !previousToken) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(publicKey) });
  const preferences = pushSettings().preferences;
  await registerSubscription(subscription, locale, expenseDay, preferences);
  savePushSettings(true, preferences);
}

export async function disablePush() {
  const token = pushDeviceToken();
  if (token) await dongFetch("/push/subscription", { method: "DELETE", body: JSON.stringify({ deviceToken: token }) });
  savePushSettings(false, pushSettings().preferences);
  const registration = await navigator.serviceWorker.getRegistration();
  registration?.active?.postMessage({ type: "CLEAR_PUSH_SETTINGS" });
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}

let syncChain: Promise<void> = Promise.resolve();
export function syncPush(locale: Locale, expenseDay: string | null) {
  syncChain = syncChain.catch(() => {}).then(async () => {
    const state = pushSettings();
    if (!pushSupported() || !state.enabled || Notification.permission !== "granted" || !navigator.onLine || !pushDeviceToken()) return;
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) await registerSubscription(subscription, locale, expenseDay, state.preferences);
  });
  return syncChain;
}
