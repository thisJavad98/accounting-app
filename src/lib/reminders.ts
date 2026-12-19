import { dayKey, todayKey } from "./dates";
import { formatMinorMoney } from "./format";
import type { Commitment } from "./v2-types";
import type { Currency, Locale } from "./types";
import type { FundingSnapshot } from "./funding";
import { expandCommitment } from "./commitments";

export type Reminder = {
  id: string;
  commitmentId: string;
  title: string;
  dueAt: number;
  daysBefore: number;
  shortfallMinor: bigint;
  currency: Currency;
  fa: string;
  en: string;
};

function daysUntil(dueAt: number, now: number): number {
  const due = dayKey(new Date(dueAt));
  const today = dayKey(new Date(now));
  const start = new Date(`${today}T12:00:00`).getTime();
  const end = new Date(`${due}T12:00:00`).getTime();
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
}

function copy(daysBefore: number, title: string, shortfallMinor: bigint, currency: Currency): { fa: string; en: string } {
  const amountFa = formatMinorMoney(shortfallMinor, "fa", currency);
  const amountEn = formatMinorMoney(shortfallMinor, "en", currency);
  const unitFa = currency === "IRT" ? "تومان" : currency;
  if (shortfallMinor > BigInt(0)) {
    if (daysBefore === 0) {
      return {
        fa: `امروز سررسید «${title}» است و براساس اطلاعات فعلی، ${amountFa} ${unitFa} کسری موجودی احتمالی دارید.`,
        en: `“${title}” is due today and current records suggest a possible shortfall of ${amountEn} ${currency}.`,
      };
    }
    if (daysBefore === 1) {
      return {
        fa: `یک روز تا سررسید «${title}» باقی مانده و براساس اطلاعات فعلی، ${amountFa} ${unitFa} کسری موجودی احتمالی دارید.`,
        en: `One day remains until “${title}” and current records suggest a possible shortfall of ${amountEn} ${currency}.`,
      };
    }
    if (daysBefore === 3) {
      return {
        fa: `سه روز تا سررسید «${title}» باقی مانده و براساس اطلاعات فعلی، ${amountFa} ${unitFa} کسری موجودی احتمالی دارید.`,
        en: `Three days remain until “${title}” is due and current records suggest a possible shortfall of ${amountEn} ${currency}.`,
      };
    }
    return {
      fa: `هفت روز تا سررسید «${title}» باقی مانده و براساس اطلاعات فعلی، ${amountFa} ${unitFa} کسری موجودی احتمالی دارید.`,
      en: `Seven days remain until “${title}” and current records suggest a possible shortfall of ${amountEn} ${currency}.`,
    };
  }
  if (daysBefore === 0) {
    return { fa: `امروز سررسید «${title}» است.`, en: `“${title}” is due today.` };
  }
  return {
    fa: `${daysBefore === 1 ? "یک روز" : daysBefore === 3 ? "سه روز" : "هفت روز"} تا سررسید «${title}» باقی مانده است.`,
    en: `${daysBefore} day${daysBefore === 1 ? "" : "s"} remain until “${title}”.`,
  };
}

export function dueReminders(input: {
  commitments: readonly Commitment[];
  funding: FundingSnapshot;
  locale: Locale;
  now?: number;
}): Reminder[] {
  const now = input.now ?? Date.now();
  const reminders: Reminder[] = [];
  for (const commitment of input.commitments) {
    if (commitment.status !== "pending") continue;
    for (const occurrence of expandCommitment(commitment, 14, now)) {
      const daysBefore = daysUntil(occurrence.dueAt, now);
      if (!commitment.reminderDays.includes(daysBefore)) continue;
      const text = copy(daysBefore, commitment.title, input.funding.shortfallMinor, commitment.currency);
      reminders.push({
        id: `${commitment.id}:${occurrence.dueAt}:${daysBefore}`,
        commitmentId: commitment.id,
        title: commitment.title,
        dueAt: occurrence.dueAt,
        daysBefore,
        shortfallMinor: input.funding.shortfallMinor,
        currency: commitment.currency,
        ...text,
      });
    }
  }
  return reminders;
}

export function reminderStorageKey(id: string, today = todayKey()): string {
  return `dakhl:reminder:${today}:${id}`;
}

export async function notifyDevice(reminder: Reminder, locale: Locale): Promise<boolean> {
  if (typeof Notification === "undefined") return false;
  if (Notification.permission !== "granted") return false;
  try {
    new Notification(locale === "fa" ? "دخل" : "Dakhl", {
      body: locale === "fa" ? reminder.fa : reminder.en,
      tag: reminder.id,
    });
    return true;
  } catch {
    return false;
  }
}
