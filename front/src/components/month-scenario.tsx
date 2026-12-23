"use client";

import { PiggyBank } from "@phosphor-icons/react";
import { useState } from "react";
import type { CurrencySummary } from "@/lib/finance";
import { projectedReduction } from "@/lib/monthly-finance";
import { formatNumber } from "@/lib/format";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";

export function MonthScenario({ summary, children }: { summary?: CurrencySummary; children?: React.ReactNode }) {
  const { t, settings } = useStore();
  const [cutPercent, setCutPercent] = useState<25 | 50 | 75 | 100>(100);
  const fa = settings.locale === "fa";

  const rows: [string, bigint][] = summary ? [
    [fa ? "هزینهٔ واقعی" : "Actual expenses", summary.minor.expenses],
    [fa ? "خالص جریان نقدی ثبت‌شده" : "Recorded net cash flow", summary.minor.net],
    [t.month.necessaryBuys, summary.minor.necessary],
    [t.month.unnecessaryBuys, summary.minor.unnecessary],
    [fa ? "صرفه‌جویی فرضی" : "Hypothetical savings", summary.minor.unnecessary],
    [fa ? "جریان نقدی در سناریو" : "Scenario net cash flow", summary.minor.scenarioNet],
  ] : [];

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-sunken p-4">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
          <PiggyBank size={24} weight="duotone" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-bold">{fa ? "سناریوی کاهش هزینه" : "Expense reduction scenario"}</h2>
          <p className="text-xs leading-relaxed text-muted">
            {fa ? "هزینه‌های قابل کاهش را علامت بزنید تا اثر حذف آن‌ها از یک ماه مشابه را ببینید. مبلغ‌ها و مانده‌های ثبت‌شده حفظ می‌شوند." : "Mark avoidable expenses to see what skipping them in a similar month would save. Recorded amounts and balances stay intact."}
          </p>
        </div>
      </div>
      {summary && (
        <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-surface p-3">
          {rows.map(([label, amount]) => (
            <div key={label} className="flex flex-col gap-1 rounded-xl bg-sunken p-2.5">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd><Money currency={summary.currency} value={amount} className="font-bold" /></dd>
            </div>
          ))}
        </dl>
      )}
      {summary && summary.unnecessaryCount > 0 ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-3 text-brand-ink">
          <label className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
            {fa ? "درصد هدف کاهش هزینه‌های غیرضروری" : "Target reduction in avoidable spending"}
            <FieldSelect className="w-auto!" value={cutPercent} onChange={(event) => setCutPercent(Number(event.target.value) as typeof cutPercent)}>
              {([25, 50, 75, 100] as const).map((percent) => (
                <option key={percent} value={percent}>{formatNumber(percent, settings.locale)}{settings.locale === "fa" ? "٪" : "%"}</option>
              ))}
            </FieldSelect>
          </label>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>{fa ? "کاهش برآوردی در یک ماه مشابه" : "Projected reduction in a similar month"}</span>
            <Money currency={summary.currency} value={projectedReduction(summary.minor.unnecessary, cutPercent)} className="font-bold" />
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">{fa ? "هنوز هزینه‌ای به عنوان غیرضروری علامت نخورده است." : "No expenses have been marked as avoidable yet."}</p>
      )}
      {children}
    </section>
  );
}
