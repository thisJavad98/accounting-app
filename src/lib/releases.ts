import type { Locale } from "./types";

export const RELEASE_SEEN_KEY = "dakhl:release-notes:seen";
export const RELEASE_SEEN_EVENT = "dakhl:release-notes-seen";

export type LocalizedText = Record<Locale, string>;

export type ReleaseNote = {
  id: string;
  date: LocalizedText;
  title: LocalizedText;
  items: LocalizedText[];
};

/** Newest production release first. Add a new entry whenever production ships user-facing changes. */
export const RELEASES: ReleaseNote[] = [
  {
    id: "2026-12-20-receipt-currency",
    date: { fa: "۲۹ آذر ۱۴۰۵", en: "20 December 2026" },
    title: { fa: "رسید، واحد پول و به‌روزرسانی", en: "Receipts, currency, and updates" },
    items: [
      {
        fa: "عکس یا اسکرین‌شات رسید پرداخت را انتخاب کنید. مبلغ و تاریخ خوانده می‌شود و فقط بعد از بررسی شما ثبت می‌شود.",
        en: "Choose a payment receipt photo or screenshot. Amount and date are read, and nothing is saved until you review it.",
      },
      {
        fa: "واحد پول تنظیمات روی همهٔ مبلغ‌های دخل اعمال می‌شود. ریال و تومان بدون اعشار و با جداکننده هزارگان دیده می‌شوند.",
        en: "The settings currency applies to every amount in Dakhl. Rial and toman show as whole numbers with thousands separators.",
      },
      {
        fa: "اگر دلار را انتخاب کنید، مبلغ‌ها با قیمت روز دلار تبدیل می‌شوند. یورو دیگر در تنظیمات نیست.",
        en: "If you choose dollar, amounts convert with today's dollar price. Euro is no longer offered in settings.",
      },
      {
        fa: "بعد از هر به‌روزرسانی، فهرست تغییرات را می‌بینید و با دکمه به‌روزرسانی برنامه، دخل را تازه می‌کنید.",
        en: "After each update you see the change list, and the update button refreshes Dakhl to the latest version.",
      },
    ],
  },
];

export const CURRENT_RELEASE_ID = RELEASES[0].id;

export function readSeenReleaseId(): string | null {
  try {
    return localStorage.getItem(RELEASE_SEEN_KEY);
  } catch {
    return CURRENT_RELEASE_ID;
  }
}

export function hasSeenCurrentRelease() {
  return readSeenReleaseId() === CURRENT_RELEASE_ID;
}

export function markCurrentReleaseSeen() {
  try {
    localStorage.setItem(RELEASE_SEEN_KEY, CURRENT_RELEASE_ID);
  } catch {
    /* private mode */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RELEASE_SEEN_EVENT));
}

/** First visit shows only the latest release. Later visits show every release newer than the last seen id. */
export function unseenReleases(seenId: string | null = readSeenReleaseId()): ReleaseNote[] {
  if (!seenId) return RELEASES.slice(0, 1);
  const index = RELEASES.findIndex((release) => release.id === seenId);
  if (index === 0) return [];
  if (index < 0) return RELEASES.slice(0, 1);
  return RELEASES.slice(0, index);
}
