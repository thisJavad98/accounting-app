"use client";

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { collectCalendarObligations, collectObligations } from "@/lib/commitments";
import {
  addDays, dayKey, formatDayNumber, formatMonth, formatWeekdayShort, monthDays, shiftMonth, todayKey, weekdayIndex, type DayKey,
} from "@/lib/dates";
import { canUsePlusFeature } from "@/lib/entitlements";
import { evaluateFunding } from "@/lib/funding";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";

export function FinancialCalendar() {
  const { t, settings, entitlement, commitments, scheduledPayments, recurringRules, debts, transactions, accounts, holdings } = useStore();
  const locale = settings.locale;
  const rtl = locale === "fa";
  const Prev = rtl ? CaretRight : CaretLeft;
  const Next = rtl ? CaretLeft : CaretRight;
  const [view, setView] = useState<DayKey>(() => monthDays(todayKey(), locale)[0]);
  const days = useMemo(() => monthDays(view, locale), [view, locale]);
  const lead = weekdayIndex(days[0], locale);
  const weekdays = Array.from({ length: 7 }, (_, i) => formatWeekdayShort(addDays(days[0], i - lead), locale));
  const obligations = useMemo(() => collectObligations({
    commitments, scheduledPayments, recurringRules, debts, horizonDays: 90,
  }), [commitments, scheduledPayments, recurringRules, debts]);
  const monthItems = useMemo(() => collectCalendarObligations({
    commitments, scheduledPayments, recurringRules, debts, days,
  }), [commitments, scheduledPayments, recurringRules, debts, days]);
  const funding = evaluateFunding({ transactions, accounts, holdings, obligations, currency: settings.currency });
  const outgoing = monthItems.filter((item) => item.direction === "out");
  const remaining = outgoing.filter((item) => item.status === "pending" || item.status === "upcoming" || item.status === "open");
  const byDay = new Map<string, typeof monthItems>();
  for (const item of monthItems) {
    const key = dayKey(new Date(item.dueAt));
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }
  const plus = canUsePlusFeature("financialPlanning", entitlement);

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/reports/recurring" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.v2.planning}
      </AppLink>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.v2.calendar}</h1>
        <p className="text-sm leading-relaxed text-muted">{t.v2.calendarHint}</p>
      </header>

      {!plus && commitments.length === 0 ? (
        <PlusGate feature="financialPlanning">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <button type="button" className="inline-flex size-10 items-center justify-center rounded-full text-muted" onClick={() => setView(shiftMonth(view, locale, -1))} aria-label={t.day.prevMonth}>
              <Prev size={18} weight="bold" />
            </button>
            <p className="font-bold">{formatMonth(view, locale)}</p>
            <button type="button" className="inline-flex size-10 items-center justify-center rounded-full text-muted" onClick={() => setView(shiftMonth(view, locale, 1))} aria-label={t.day.nextMonth}>
              <Next size={18} weight="bold" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
            {weekdays.map((day) => <span key={day}>{day}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} />)}
            {days.map((day) => (
              <div key={day} className={`rounded-xl px-1 py-2 ${byDay.has(day) ? "bg-brand-soft text-brand-ink" : "bg-sunken"}`}>
                <span className="block text-sm font-semibold text-ink">{formatDayNumber(day, locale)}</span>
                {byDay.has(day) && <span className="text-[10px]">{byDay.get(day)!.length}</span>}
              </div>
            ))}
          </div>
          <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4 text-sm">
            <div className="flex justify-between"><span className="text-muted">{t.v2.monthObligations}</span><Money value={outgoing.reduce((total, item) => total + BigInt(item.amountMinor), BigInt(0))} /></div>
            <div className="flex justify-between"><span className="text-muted">{t.v2.remainingObligations}</span><Money value={remaining.reduce((total, item) => total + BigInt(item.amountMinor), BigInt(0))} /></div>
            {funding.state === "warning" && <p className="text-brand-ink">{t.v2.fundsWarning}</p>}
            {funding.shortfallMinor > BigInt(0) && funding.state !== "warning" && (
              <div className="flex justify-between text-danger"><span>{t.v2.shortfall}</span><Money value={funding.shortfallMinor} /></div>
            )}
          </section>
          <ul className="flex flex-col gap-2">
            {monthItems.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 rounded-2xl bg-sunken p-4 text-sm">
                <div>
                  <p className="font-bold">{item.title}</p>
                  <p className="text-xs text-muted">{item.status === "paid" || item.status === "received" ? t.v2.paidStatus : item.status === "returned" ? t.v2.returned : item.status === "cancelled" ? t.v2.cancelledStatus : t.v2.unpaidStatus}</p>
                </div>
                <Money value={item.amountMinor} currency={item.currency} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
