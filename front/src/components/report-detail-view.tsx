"use client";

import {
  CaretLeft,
  CaretRight,
  Plus,
  Prohibit,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { navigateWithRouter } from "@/lib/offline";
import { AppLink } from "./app-link";
import {
  formatDayLong,
  fromDayKey,
  dayKey,
  formatMonth,
  monthDays,
  sameMonth,
  shiftMonth,
  todayKey,
  type DayKey,
} from "@/lib/dates";
import { summarizeTransactions } from "@/lib/finance";
import { availableReportCurrencies, scopedMonthDetails, transactionsInDays } from "@/lib/monthly-finance";
import { formatNumber, localizeDigits } from "@/lib/format";
import { useLivePrices } from "@/lib/use-live-prices";
import type { Currency } from "@/lib/types";
import { CategoryIcon } from "./category-icon";
import { Money } from "./money";
import { MonthScenario } from "./month-scenario";
import { ReportCurrency } from "./report-currency";
import { previewDays, ReportItems } from "./report-items";
import { useStore } from "./store";
import { TransactionRow } from "./transaction-row";
import { chipClass, secondaryButton } from "./ui";

function resolveMonthDay(param: string, fallback: DayKey): DayKey {
  if (/^\d{4}-\d{2}-\d{2}$/.test(param) && dayKey(fromDayKey(param)) === param) return param;
  return fallback;
}

export function ReportDetailView({ monthParam }: { monthParam: string }) {
  const {
    t,
    settings,
    transactions,
    setSelectedDay,
    openSheet,
    toggleUnnecessary,
  } = useStore();
  const router = useRouter();
  const locale = settings.locale;
  const today = todayKey();
  const rtl = locale === "fa";
  const Prev = rtl ? CaretRight : CaretLeft;
  const Next = rtl ? CaretLeft : CaretRight;

  const requestedMonth = monthParam === "offline-shell" ? window.location.pathname.split("/").at(-1) ?? "" : monthParam;
  const days = useMemo(
    () => monthDays(resolveMonthDay(requestedMonth, today), locale),
    [requestedMonth, today, locale],
  );
  const monthStartDay = days[0];
  const isCurrentMonth = sameMonth(monthStartDay, today, locale);

  const [tab, setTab] = useState<"all" | "titles" | "unnecessary">("all");
  const [preferredUnit, setPreferredUnit] = useState<Currency | null>(null);
  const inMonth = useMemo(() => transactionsInDays(transactions, days[0], days[days.length - 1]), [transactions, days]);
  const { irrPerUsd } = useLivePrices(settings.currency);
  const units = useMemo(() => availableReportCurrencies(inMonth, settings.currency, irrPerUsd), [inMonth, settings.currency, irrPerUsd]);
  const unit = preferredUnit && units.includes(preferredUnit) ? preferredUnit : units[0];
  const data = useMemo(() => scopedMonthDetails(inMonth, unit, irrPerUsd), [inMonth, unit, irrPerUsd]);
  const summary = useMemo(() => summarizeTransactions(data.entries, unit, "IRT", irrPerUsd)[0], [data.entries, unit, irrPerUsd]);
  const activeTab = tab === "unnecessary" && data.unnecessaryIds.length === 0 ? "all" : tab;

  function goMonth(direction: 1 | -1) {
    const nextStart = shiftMonth(monthStartDay, locale, direction);
    setSelectedDay(sameMonth(nextStart, today, locale) ? today : nextStart);
    navigateWithRouter(router, `/app/reports/${nextStart}`);
  }

  function addIncomeForMonth() {
    setSelectedDay(isCurrentMonth ? today : days[days.length - 1]);
    openSheet({ type: "tx", id: null, kind: "income", category: "salary" });
  }

  function addExpenseForMonth() {
    setSelectedDay(isCurrentMonth ? today : days[days.length - 1]);
    openSheet({ type: "tx", id: null, kind: "expense" });
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <div className="flex items-center justify-between gap-2">
        <AppLink
          href="/app/reports"
          className="inline-flex h-10 items-center gap-1 rounded-full bg-sunken ps-2.5 pe-4 text-sm font-medium text-ink active:scale-[0.97]"
        >
          <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
          {t.reports.backToReports}
        </AppLink>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={t.month.prevMonth}
            onClick={() => goMonth(-1)}
            className="inline-flex size-9 items-center justify-center rounded-full bg-sunken text-ink active:scale-95"
          >
            <Prev size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t.month.nextMonth}
            disabled={isCurrentMonth}
            onClick={() => goMonth(1)}
            className="inline-flex size-9 items-center justify-center rounded-full bg-sunken text-ink active:scale-95 disabled:opacity-30"
          >
            <Next size={16} aria-hidden />
          </button>
        </div>
      </div>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-black tracking-tight">
          {t.reports.reportOf(formatMonth(monthStartDay, locale))}
        </h1>
      </header>

      <ReportCurrency currencies={units} selected={unit} onChange={setPreferredUnit} />
      <MonthScenario summary={summary} />

      {/* Incoming Money & Salary Section */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{t.reports.incoming}</h2>
          <button
            type="button"
            onClick={addIncomeForMonth}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-soft px-3 text-xs font-bold text-brand-ink active:scale-95"
          >
            <Plus size={14} weight="bold" aria-hidden />
            {t.reports.addIncome}
          </button>
        </div>

        {data.income.length > 0 ? (
          <ReportItems key={`income:${monthStartDay}:${unit}`} count={data.income.length}>
            {(limit) => (
              <ul className="flex flex-col rounded-2xl bg-sunken px-3 py-1">
                {data.income.slice(0, limit).map((tx) => (
                  <li key={tx.id}>
                    <TransactionRow tx={tx} />
                  </li>
                ))}
              </ul>
            )}
          </ReportItems>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-4">
            <p className="text-xs leading-relaxed text-muted">{t.reports.noIncome}</p>
          </div>
        )}
      </section>

      {/* User's Buys & Unnecessary Cleanup Section */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">{t.reports.buysListTitle}</h2>
            <button
              type="button"
              onClick={addExpenseForMonth}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-sunken px-3 text-xs font-bold text-ink active:scale-95"
            >
              <Plus size={14} weight="bold" aria-hidden />
              {t.reports.addExpense}
            </button>
          </div>
          <p className="text-xs leading-relaxed text-muted">{rtl ? "برای دیدن اثر کاهش هزینه، موارد غیرضروری را علامت بزنید." : "Mark avoidable expenses to see their impact on the monthly scenario."}</p>

          {data.expenses.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                aria-pressed={activeTab === "all"}
                onClick={() => setTab("all")}
                className={chipClass(activeTab === "all")}
              >
                {t.reports.allBuys} ({formatNumber(data.expenses.length, locale)})
              </button>
              <button
                type="button"
                aria-pressed={activeTab === "titles"}
                onClick={() => setTab("titles")}
                className={chipClass(activeTab === "titles")}
              >
                {t.reports.byTitle}
              </button>
              {data.unnecessaryIds.length > 0 && (
                <button
                  type="button"
                  aria-pressed={activeTab === "unnecessary"}
                  onClick={() => setTab("unnecessary")}
                  className={chipClass(activeTab === "unnecessary")}
                >
                  {t.reports.unnecessaryOnly} ({formatNumber(data.unnecessaryIds.length, locale)})
                </button>
              )}
            </div>
          )}
        </div>

        {data.expenses.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line px-5 py-6">
            <h3 className="font-bold">{t.reports.emptyMonthTitle}</h3>
            <p className="text-xs leading-relaxed text-muted">{t.reports.emptyMonthBody}</p>
            <button
              type="button"
              onClick={addExpenseForMonth}
              className={`${secondaryButton} h-10 w-auto px-4 text-xs`}
            >
              <Plus size={15} weight="bold" aria-hidden />
              {t.reports.addExpense}
            </button>
          </div>
        ) : activeTab === "titles" ? (
          <ReportItems key={`titles:${monthStartDay}:${unit}`} count={data.titles.length}>
            {(limit) => (
              <ul className="flex flex-col gap-1">
                {data.titles.slice(0, limit).map((item) => (
                  <li key={item.key} className="flex items-center gap-2 py-2">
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
                      {item.allUnnecessary ? t.reports.keepNecessary : t.reports.markUnnecessary}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ReportItems>
        ) : (
          <ReportItems key={`${activeTab}:${monthStartDay}:${unit}`}
            count={activeTab === "unnecessary" ? data.unnecessaryIds.length : data.expenses.length}>
            {(limit) => (
              <div className="flex flex-col gap-5">
                {previewDays(activeTab === "unnecessary" ? data.unnecessaryByDay : data.expensesByDay, limit).map(([day, txs]) => (
                  <div key={day} className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted">{formatDayLong(day, locale)}</span>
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
    </div>
  );
}
