"use client";

import { CaretRight, SlidersHorizontal, Target } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { formatDayNumber, formatMonthName, todayKey } from "@/lib/dates";
import { formatMinorMoney, formatNumber } from "@/lib/format";
import { spendingStatus } from "@/lib/spending";
import type { SpendingPlan } from "@/lib/types";
import { AppLink } from "./app-link";
import { useStore } from "./store";

export function SpendingLink() {
  const { settings } = useStore();
  const fa = settings.locale === "fa";
  const active = settings.spendingPlan?.enabled;
  return (
    <AppLink href="/app/settings/spending" className="flex items-center gap-3 rounded-2xl bg-sunken p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">
        <Target weight="duotone" size={23} aria-hidden />
      </span>
      <span className="flex-1">
        <strong className="block">{fa ? "مدیریت هزینه" : "Spending plan"}</strong>
        <span className="text-xs text-muted">{fa ? "سقف خرج ماهانه و دستیار خرج" : "Monthly limit and spending assistant"}</span>
      </span>
      {active && <span className="text-xs font-bold text-brand-ink">{fa ? "فعال" : "On"}</span>}
      <CaretRight className="text-muted rtl:rotate-180" aria-hidden />
    </AppLink>
  );
}

export function SpendingCard({ plan, rate }: { plan: SpendingPlan; rate: number | null }) {
  const { settings: { locale }, transactions, t } = useStore();
  const fa = locale === "fa";
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const update = () => setToday(todayKey());
    const interval = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, []);
  const { start, end, percent, spent, remaining, mood, skipped } = useMemo(
    () => spendingStatus(plan, transactions, today, rate), [plan, transactions, today, rate],
  );
  const money = (amount: bigint) => formatMinorMoney(amount, locale, plan.currency);
  const unit = t.currencies[plan.currency];
  const over = remaining < 0;
  const danger = over || mood === "limit" || mood === "warn";
  const title = fa ? "مدیریت هزینه" : "Spending plan";
  return (
    <AppLink href="/app/settings/spending" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <strong className="flex items-center gap-1.5 text-sm">
          <Target size={19} weight="duotone" className="text-brand-ink" aria-hidden />{title}
        </strong>
        <span className="flex items-center gap-2 text-xs text-muted">
          {formatDayNumber(start, locale)} {formatMonthName(start, locale)} – {formatDayNumber(end, locale)} {formatMonthName(end, locale)}
          <SlidersHorizontal size={16} aria-hidden />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <bdi className={`text-2xl font-black tabular-nums ${danger ? "text-danger" : ""}`}>{money(over ? -remaining : remaining)}</bdi>
        <span className="text-sm">{unit} {over ? (fa ? "بیشتر از سقف" : "over budget") : (fa ? "مانده" : "left")}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-sunken">
        <div className={`h-full rounded-full motion-safe:transition-[width] ${danger ? "bg-danger" : mood === "watch" ? "bg-amber-500" : "bg-brand"}`}
          style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-1 text-xs text-muted">
        <span>{fa ? "خرج‌شده" : "Spent"} <bdi>{money(spent)}</bdi> {fa ? "از" : "of"} <bdi>{money(BigInt(plan.limitMinor))}</bdi> {unit}</span>
        <bdi className="font-bold">{formatNumber(percent, locale, 0)}{fa ? "٪" : "%"}</bdi>
      </div>
      {skipped > 0 && <p className="text-xs text-danger">{fa ? "خرج‌های بدون نرخ تبدیل حساب نشده‌اند." : "Expenses without a conversion rate are excluded."}</p>}
    </AppLink>
  );
}
