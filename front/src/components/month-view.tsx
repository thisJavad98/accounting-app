"use client";

import { CaretLeft, CaretRight, ChartDonut, PiggyBank, Plus, Prohibit } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  formatDayLong,
  formatDayNumber,
  formatMonth,
  monthDays,
  sameMonth,
  shiftMonth,
  todayKey,
} from "@/lib/dates";
import { categoryLabel } from "@/lib/categories";
import { summarizeTransactions } from "@/lib/finance";
import { availableReportCurrencies, monthlyAverage, scopedMonthDetails, transactionsInDays } from "@/lib/monthly-finance";
import { formatMinorMoney, formatNumber, localizeDigits } from "@/lib/format";
import { useLivePrices } from "@/lib/use-live-prices";
import { navigateWithRouter } from "@/lib/offline";
import type { Currency } from "@/lib/types";
import { AppLink } from "./app-link";
import { CategoryIcon } from "./category-icon";
import { Money } from "./money";
import { MonthScenario } from "./month-scenario";
import { ReportCurrency } from "./report-currency";
import { previewDays, ReportItems } from "./report-items";
import { useStore } from "./store";
import { TransactionRow } from "./transaction-row";
import { chipClass, primaryButton } from "./ui";

export function MonthView() {
  const {
    t,
    settings,
    transactions,
    selectedDay,
    setSelectedDay,
    openSheet,
    toggleUnnecessary,
  } = useStore();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<"titles" | "entries" | "unnecessary">("titles");
  const [preferredUnit, setPreferredUnit] = useState<Currency | null>(null);
  const locale = settings.locale;
  const today = todayKey();
  const rtl = locale === "fa";
  const Prev = rtl ? CaretRight : CaretLeft;
  const Next = rtl ? CaretLeft : CaretRight;

  const days = useMemo(() => monthDays(selectedDay, locale), [selectedDay, locale]);
  const isCurrentMonth = sameMonth(selectedDay, today, locale);

  const inMonth = useMemo(() => transactionsInDays(transactions, days[0], days[days.length - 1]), [days, transactions]);
  const { irrPerUsd } = useLivePrices(settings.currency);
  const units = useMemo(() => availableReportCurrencies(inMonth, settings.currency, irrPerUsd), [inMonth, settings.currency, irrPerUsd]);
  const unit = preferredUnit && units.includes(preferredUnit) ? preferredUnit : units[0];
  const data = useMemo(() => scopedMonthDetails(inMonth, unit, irrPerUsd), [inMonth, unit, irrPerUsd]);
  const summary = useMemo(() => summarizeTransactions(data.entries, unit, "IRT", irrPerUsd)[0], [data.entries, unit, irrPerUsd]);
  const spent = summary?.minor.expenses ?? BigInt(0);
  const received = summary?.minor.income ?? BigInt(0);
  const net = summary?.minor.net ?? BigInt(0);
  const maxDay = Math.max(1, ...Array.from(data.perDay.values(), Number));
  const elapsed = isCurrentMonth ? days.indexOf(today) + 1 : days.length;
  const average = monthlyAverage(spent, elapsed);
  const categories = [...(summary?.categoryExpenses ?? [])].sort((a, b) => a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1);
  const activeTab = tab === "unnecessary" && data.unnecessaryIds.length === 0 ? "titles" : tab;

  function goMonth(direction: 1 | -1) {
    const first = shiftMonth(selectedDay, locale, direction);
    setSelectedDay(sameMonth(first, today, locale) ? today : first);
  }

  function openDay(day: string) {
    setSelectedDay(day);
    navigateWithRouter(router, "/app");
  }

  function addSalaryOrIncome() {
    openSheet({ type: "tx", id: null, kind: "income", category: "salary" });
  }

  return (
    <div className="flex flex-col gap-8 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label={t.month.prevMonth}
          onClick={() => goMonth(-1)}
          className="inline-flex size-10 items-center justify-center rounded-full bg-sunken text-ink active:scale-95"
        >
          <Prev size={18} aria-hidden />
        </button>
        <h1 className="text-lg font-bold tracking-tight">{formatMonth(selectedDay, locale)}</h1>
        <button
          type="button"
          aria-label={t.month.nextMonth}
          disabled={isCurrentMonth}
          onClick={() => goMonth(1)}
          className="inline-flex size-10 items-center justify-center rounded-full bg-sunken text-ink active:scale-95 disabled:opacity-30"
        >
          <Next size={18} aria-hidden />
        </button>
      </header>

      <ReportCurrency currencies={units} selected={unit} onChange={setPreferredUnit} />
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{t.month.spent}</p>
          <Money value={spent} currency={unit} className="text-4xl font-black tracking-tight" unitClassName="text-base font-semibold text-muted" />
        </div>
        <dl className="grid grid-cols-3 gap-2">
          {[
            { label: t.month.income, value: received, sign: received > 0 ? "+" as const : undefined },
            { label: rtl ? "خالص جریان نقدی" : "Net cash flow", value: net },
            { label: t.month.avgDay, value: average },
          ].map((item) => (
            <div key={item.label} className="flex flex-col gap-1 rounded-2xl bg-sunken px-3 py-3">
              <dt className="text-xs font-medium text-muted">{item.label}</dt>
              <dd>
                <Money value={item.value} currency={unit} sign={item.sign} className="flex-wrap text-sm font-bold" unitClassName="text-[10px] font-medium text-muted" />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {data.entries.length === 0 ? (
        <section className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line px-5 py-7">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-sunken text-muted">
            <ChartDonut size={26} weight="duotone" aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-bold">{t.month.emptyTitle}</h2>
            <p className="text-sm leading-relaxed text-muted">{t.month.emptyBody}</p>
          </div>
          <button type="button" onClick={() => openSheet({ type: "add" })} className={`${primaryButton} h-11 w-auto px-5 text-sm`}>
            {t.nav.add}
          </button>
        </section>
      ) : (
        <>
          <MonthScenario summary={summary}>
            <AppLink href={`/app/reports/${days[0]}`} className={`${primaryButton} h-11 text-sm`}>
              <PiggyBank size={18} weight="bold" aria-hidden />
              {t.month.openFullReport}
            </AppLink>
          </MonthScenario>

          {/* Incoming Money & Salary Section */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">{t.month.incomingTitle}</h2>
              <button
                type="button"
                onClick={addSalaryOrIncome}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-soft px-3 text-xs font-bold text-brand-ink active:scale-95"
              >
                <Plus size={14} weight="bold" aria-hidden />
                {t.month.addIncome}
              </button>
            </div>
            {data.income.length > 0 ? (
              <ReportItems key={`income:${days[0]}:${unit}`} count={data.income.length}>
                {(limit) => (
                  <ul className="flex flex-col">
                    {data.income.slice(0, limit).map((tx) => (
                      <li key={tx.id}>
                        <TransactionRow tx={tx} />
                      </li>
                    ))}
                  </ul>
                )}
              </ReportItems>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3.5">
                <p className="text-xs leading-relaxed text-muted">{t.month.noIncomeHint}</p>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-bold">{t.month.daily}</h2>
            <div className="flex h-32 items-end gap-[3px]">
              {days.map((day, i) => {
                const value = data.perDay.get(day) ?? BigInt(0);
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => openDay(day)}
                    aria-label={`${formatDayLong(day, locale)}: ${formatMinorMoney(value, locale, unit)} ${t.currencies[unit]}`}
                    className="group flex h-full flex-1 items-end"
                  >
                    <motion.span
                      className={`block w-full origin-bottom rounded-full ${
                        value ? (isToday ? "bg-brand" : "bg-brand/45 group-active:bg-brand") : "bg-line"
                      }`}
                      style={{ height: value ? `${Math.max(6, (Number(value) / maxDay) * 100)}%` : 3 }}
                      initial={reduce ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ type: "spring", stiffness: 160, damping: 22, delay: i * 0.012 }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between text-xs text-muted tabular-nums">
              <span>{formatDayNumber(days[0], locale)}</span>
              <span>{formatDayNumber(days[days.length - 1], locale)}</span>
            </div>
          </section>

          {categories.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className="font-bold">{t.month.byCategory}</h2>
              <ul className="flex flex-col gap-4">
                {categories.map(([category, total]) => {
                  const share = Number(total) / Math.max(1, Number(spent));
                  return (
                    <li key={category} className="flex items-center gap-3">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-sunken">
                        <CategoryIcon category={category} />
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {localizeDigits(categoryLabel(category, t.categories, settings.customCategories), locale)}
                          </span>
                          <Money value={total} currency={unit} className="text-sm font-bold" unitClassName="text-[10px] text-muted" />
                        </div>
                        <div className="flex items-center gap-2">
                          <motion.span
                            className="block h-1.5 rounded-full bg-brand"
                            style={{ width: `${Math.max(2, share * 100)}%`, transformOrigin: rtl ? "right" : "left" }}
                            initial={reduce ? false : { scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                          />
                          <span className="shrink-0 text-xs text-muted tabular-nums">
                            {formatNumber(Math.round(share * 100), locale)}{locale === "fa" ? "٪" : "%"}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {data.expenses.length > 0 && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <h2 className="font-bold">{t.month.bought}</h2>
                <p className="text-xs leading-relaxed text-muted">{rtl ? "هزینه‌های قابل کاهش را برای سناریوی ماهانه علامت بزنید." : "Mark avoidable expenses for the monthly scenario."}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    aria-pressed={activeTab === "titles"}
                    onClick={() => setTab("titles")}
                    className={chipClass(activeTab === "titles")}
                  >
                    {t.month.groupByTitle}
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeTab === "entries"}
                    onClick={() => setTab("entries")}
                    className={chipClass(activeTab === "entries")}
                  >
                    {t.month.allEntries}
                  </button>
                  {data.unnecessaryIds.length > 0 && (
                    <button
                      type="button"
                      aria-pressed={activeTab === "unnecessary"}
                      onClick={() => setTab("unnecessary")}
                      className={chipClass(activeTab === "unnecessary")}
                    >
                      {t.month.onlyUnnecessary} ({formatNumber(data.unnecessaryIds.length, locale)})
                    </button>
                  )}
                </div>
              </div>

              {activeTab === "titles" ? (
                <ReportItems key={`titles:${days[0]}:${unit}`} count={data.titles.length}>
                  {(limit) => (
                    <ul className="flex flex-col gap-1">
                      {data.titles.slice(0, limit).map((item) => (
                        <li key={item.key} className="flex items-center gap-2.5 py-2">
                          <span
                            className={`inline-flex size-10 shrink-0 items-center justify-center rounded-2xl ${
                              item.allUnnecessary
                                ? "bg-brand-soft text-brand-ink"
                                : item.title
                                  ? "bg-sunken"
                                  : "bg-brand-soft text-brand-ink"
                            }`}
                          >
                            <CategoryIcon category={item.category} />
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span
                              className={`truncate font-semibold ${
                                item.allUnnecessary ? "text-muted" : item.title ? "" : "text-brand-ink"
                              }`}
                            >
                              {item.title ? localizeDigits(item.title, locale) : t.day.untitled}
                            </span>
                            <span className="text-xs text-muted">{t.month.times(formatNumber(item.count, locale))}</span>
                          </div>
                          <Money
                            value={item.total} currency={unit}
                            className={`shrink-0 font-bold ${item.allUnnecessary ? "text-muted" : ""}`}
                          />
                          <button
                            type="button"
                            aria-pressed={item.allUnnecessary}
                            onClick={() => toggleUnnecessary(item.ids, !item.allUnnecessary)}
                            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors active:scale-95 ${
                              item.allUnnecessary ? "bg-brand text-on-brand" : "bg-sunken text-muted"
                            }`}
                          >
                            <Prohibit size={13} weight={item.allUnnecessary ? "bold" : "regular"} aria-hidden />
                            {item.allUnnecessary ? t.month.unmarkUnnecessary : t.month.markUnnecessary}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </ReportItems>
              ) : (
                <ReportItems key={`${activeTab}:${days[0]}:${unit}`}
                  count={activeTab === "unnecessary" ? data.unnecessaryIds.length : data.entries.length}>
                  {(limit) => (
                    <div className="flex flex-col gap-5">
                      {previewDays(activeTab === "unnecessary" ? data.unnecessaryByDay : data.byDay, limit).map(([day, txs]) => (
                        <div key={day} className="flex flex-col">
                          <button
                            type="button"
                            onClick={() => openDay(day)}
                            className="self-start text-xs font-semibold text-muted underline-offset-4 hover:underline"
                            aria-label={`${t.month.openDay}: ${formatDayLong(day, locale)}`}
                          >
                            {formatDayLong(day, locale)}
                          </button>
                          {txs.map((tx) => (
                            <TransactionRow key={tx.id} tx={tx} showUnnecessaryAction />
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </ReportItems>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
