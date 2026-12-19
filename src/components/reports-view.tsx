"use client";

import { CaretLeft, CaretRight, ChartDonut, PiggyBank } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { todayKey, type DayKey } from "@/lib/dates";
import type { CurrencySummary } from "@/lib/finance";
import { summarizeMonthlyReports } from "@/lib/monthly-finance";
import { formatNumber } from "@/lib/format";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { useStore } from "./store";
import { chipClass, primaryButton } from "./ui";

export function ReportsView() {
  const { t, settings, transactions, setSelectedDay } = useStore();
  const locale = settings.locale;
  const fa = locale === "fa";
  const today = todayKey();
  const Chevron = fa ? CaretLeft : CaretRight;
  const [selectedStart, setSelectedStart] = useState<DayKey | null>(null);

  const months = useMemo(
    () => summarizeMonthlyReports(transactions, today, locale, settings.currency),
    [today, locale, transactions, settings.currency],
  );

  const latest = months.find((month) => month.totals.length > 0);
  const active = months.find((month) => month.start === selectedStart) ?? latest ?? months[0];

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.reports.title}</h1>
        <p className="text-sm leading-relaxed text-muted">{fa ? "درآمد، هزینه و جریان نقدی ثبت‌شده را به تفکیک ماه و ارز بررسی کنید." : "Review recorded income, expenses, and cash flow by month and currency."}</p>
      </header>

      <AppLink href="/app/reports/budget" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-bold">{t.v2.budget}</span>
          <span className="text-xs leading-relaxed text-muted">{t.v2.budgetHint}</span>
        </div>
        <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
      </AppLink>

      <AppLink href="/app/reports/insights" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-bold">{t.v2.insightsPlus}</span>
          <span className="text-xs leading-relaxed text-muted">{t.v2.planInsightsBody}</span>
        </div>
        <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
      </AppLink>

      <AppLink href="/app/reports/recurring" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-bold">{t.v2.planning}</span>
          <span className="text-xs leading-relaxed text-muted">{t.v2.planningHint}</span>
        </div>
        <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
      </AppLink>

      <AppLink href="/app/reports/advanced" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-bold">{t.v2.advancedReports}</span>
          <span className="text-xs leading-relaxed text-muted">{t.v2.plusHint}</span>
        </div>
        <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
      </AppLink>

      <AppLink href="/app/month" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
            <ChartDonut size={22} weight="duotone" aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-bold">{t.reports.monthLink}</span>
            <span className="text-xs leading-relaxed text-muted">{fa ? "درآمد، هزینه و سناریوی پس‌انداز ماه جاری" : "This month’s income, expenses, and savings scenario"}</span>
          </div>
        </div>
        <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
      </AppLink>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-xs font-bold text-muted">{t.reports.latestMonths}</h2>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 py-0.5">
          {months.map((month) => (
            <button key={month.start} type="button" onClick={() => setSelectedStart(month.start)}
              aria-pressed={month === active} className={chipClass(month === active)}>
              {month.label}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-sunken p-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-on-brand">
            <PiggyBank size={24} weight="duotone" aria-hidden />
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black tracking-tight">{active.label}</h2>
            {active.isCurrent && <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-ink">{t.reports.currentBadge}</span>}
          </div>
        </div>
        {active.totals.length
          ? active.totals.map((summary) => <MonthTotals key={summary.currency} summary={summary} />)
          : <p className="rounded-2xl bg-surface p-3 text-sm text-muted">{fa ? "برای این ماه درآمد یا هزینه‌ای ثبت نشده است." : "No income or expenses are recorded for this month."}</p>}
        {(() => {
          const previous = months.find((month) => month.start < active.start && month.totals.length > 0);
          const currentExpenses = active.totals[0]?.minor.expenses;
          const previousExpenses = previous?.totals[0]?.minor.expenses;
          if (currentExpenses === undefined || previousExpenses === undefined) return null;
          return (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>{t.v2.vsPrevious}</span>
              <Money value={previousExpenses} currency={active.totals[0].currency} className="font-semibold text-ink" />
            </div>
          );
        })()}
        <AppLink href={`/app/reports/${active.start}`} onClick={() => setSelectedDay(active.start)}
          className={`${primaryButton} h-12 text-sm`}>
          {t.reports.openDetail}
          <Chevron size={16} weight="bold" aria-hidden />
        </AppLink>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold">{fa ? "آرشیو گزارش‌ها" : "Report archive"}</h2>
        <ul className="flex flex-col gap-2.5">
          {months.map((month) => (
            <li key={month.start}>
              <AppLink href={`/app/reports/${month.start}`} onClick={() => setSelectedDay(month.start)}
                className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
                <div className="flex min-w-0 flex-col gap-2">
                  <span className="font-bold">{month.label}</span>
                  {month.totals.map(({ currency, minor }) => (
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted" key={currency}>
                      <span>{t.month.income} <Money currency={currency} value={minor.income} className="font-semibold text-ink" /></span>
                      <span>{t.reports.buys} <Money currency={currency} value={minor.expenses} className="font-semibold text-ink" /></span>
                    </div>
                  ))}
                </div>
                <Chevron size={18} className="shrink-0 text-faint" aria-hidden />
              </AppLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MonthTotals({ summary }: { summary: CurrencySummary }) {
  const { t, settings } = useStore();
  const { currency, minor } = summary;
  const fa = settings.locale === "fa";
  const rows: [string, bigint][] = [
    [t.reports.incoming, minor.income],
    [t.reports.buys, minor.expenses],
    [fa ? "خالص جریان نقدی ثبت‌شده" : "Recorded net cash flow", minor.net],
    [fa ? "صرفه‌جویی فرضی" : "Hypothetical savings", minor.unnecessary],
  ];

  return (
    <div className="rounded-2xl bg-surface p-3">
      <p className="pb-2 text-xs text-muted">
        {t.reports.summaryCount(formatNumber(summary.incomeCount, settings.locale), formatNumber(summary.expenseCount, settings.locale))}
      </p>
      <dl className="grid grid-cols-2 gap-2">
        {rows.map(([label, amount]) => (
          <div key={label} className="rounded-xl bg-sunken p-2.5">
            <dt className="text-xs text-muted">{label}</dt>
            <dd><Money currency={currency} value={amount} className="text-sm font-bold" /></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
