"use client";

import { useMemo, useState } from "react";
import { cashflowSeries, type CashflowView } from "@/lib/cashflow";
import { formatDayNumber, formatMonth, todayKey } from "@/lib/dates";
import { v2 } from "@/lib/v2-copy";
import { useStore } from "./store";
import { chipClass } from "./ui";

export function CashflowChart() {
  const { settings, transactions } = useStore();
  const words = v2[settings.locale];
  const [view, setView] = useState<CashflowView>("daily");
  const series = useMemo(
    () => cashflowSeries(transactions, view, settings.locale, settings.currency, todayKey()),
    [transactions, view, settings.locale, settings.currency],
  );
  const max = Math.max(1, ...series.map((point) => Math.max(point.income, point.expenses)));
  const empty = series.every((point) => point.income === 0 && point.expenses === 0);

  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">{words.cashflow}</h2>
        <div className="flex gap-2">
          {(["daily", "weekly", "monthly"] as const).map((item) => (
            <button key={item} type="button" className={chipClass(view === item)} onClick={() => setView(item)}>
              {words[item]}
            </button>
          ))}
        </div>
      </div>
      {empty ? (
        <p className="text-sm text-muted">{words.emptyChart}</p>
      ) : (
        <>
          <div className="flex h-36 items-end gap-1" role="img" aria-label={words.cashflow}>
            {series.map((point) => (
              <div key={point.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <div className="flex h-28 w-full items-end justify-center gap-0.5">
                  <span className="w-1.5 rounded-t bg-income" style={{ height: `${(point.income / max) * 100}%` }} />
                  <span className="w-1.5 rounded-t bg-expense" style={{ height: `${(point.expenses / max) * 100}%` }} />
                </div>
                <span className="truncate text-[10px] text-faint">
                  {view === "monthly" ? formatMonth(point.labelDay, settings.locale) : formatDayNumber(point.labelDay, settings.locale)}
                </span>
              </div>
            ))}
          </div>
          <table className="sr-only">
            <caption>{words.cashflow}</caption>
            <tbody>
              {series.map((point) => (
                <tr key={point.key}>
                  <th>{point.key}</th>
                  <td>{point.income}</td>
                  <td>{point.expenses}</td>
                  <td>{point.net}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
