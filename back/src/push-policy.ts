export type PushKind = "chat" | "debt" | "daily" | "release" | "test";
export type PushPreferences = { chat: boolean; debt: boolean; daily: boolean; releases: boolean };
export type PushPayload = { title: string; body: string; url: string; tag: string; kind: PushKind };

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = { chat: true, debt: true, daily: true, releases: true };

export function pushEndpointAllowed(endpoint: string) {
  try {
    const url = new URL(endpoint);
    const host = url.hostname;
    return url.protocol === "https:" && !url.username && !url.password && !url.port && (
      host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") || host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

export function parsePushPreferences(value: unknown): PushPreferences | null {
  if (!value || typeof value !== "object") return null;
  const prefs = value as Record<string, unknown>;
  if (!["chat", "debt", "daily", "releases"].every((key) => typeof prefs[key] === "boolean")) return null;
  return { chat: prefs.chat as boolean, debt: prefs.debt as boolean, daily: prefs.daily as boolean, releases: prefs.releases as boolean };
}

export function notificationDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function validExpenseDay(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= notificationDay();
}

export function pushPayload(kind: PushKind, locale: string, context: { roomId?: string; roomName?: string; releaseId?: string; releaseTitle?: string } = {}): PushPayload {
  const fa = locale !== "en";
  const room = context.roomName ?? "";
  const url = context.roomId ? `/app/dong/${context.roomId}` : "/app";
  switch (kind) {
    case "chat": return { kind, title: room, body: fa ? "پیام جدیدی در گفتگوی گروه دارید." : "You have a new message in your group.", url: `${url}?tab=chat`, tag: `chat-${context.roomId}` };
    case "debt": return { kind, title: fa ? "یادآوری تسویهٔ دَنگی دُنگی" : "Dongi Dongi settlement reminder", body: fa ? "در گروه سهم پرداخت‌نشده دارید. مانده و کارت‌های تسویه را ببینید." : "You have an unpaid share. Check the balance and settlement cards.", url, tag: `debt-${context.roomId}` };
    case "daily": return { kind, title: fa ? "خرج‌های امروزتان را ثبت کنید" : "Add today's expenses", body: fa ? "امروز هنوز خرجی ثبت نکرده‌اید. چند لحظه برای ثبت خرج‌ها وقت بگذارید." : "You haven't logged an expense today. Take a moment to add your spending.", url: "/app#add-expense", tag: "daily-expenses" };
    case "release": return { kind, title: fa ? "دخل به‌روز شد" : "Dakhl was updated", body: context.releaseTitle ?? (fa ? "امکانات نسخهٔ جدید را ببینید." : "See what's new in this release."), url: "/app#release-notes", tag: `release-${context.releaseId}` };
    case "test": return { kind, title: fa ? "اعلان‌های دخل فعال است" : "Dakhl notifications are enabled", body: fa ? "این یک اعلان آزمایشی است." : "This is a test notification.", url: "/app/settings", tag: "dakhl-push-test" };
  }
}
