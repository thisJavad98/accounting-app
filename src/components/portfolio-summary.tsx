"use client";

import { TrendDown, TrendUp } from "@phosphor-icons/react";
import { formatNumber } from "@/lib/format";
import type { PortfolioCurrencyTotal } from "@/lib/portfolio";
import type { Currency } from "@/lib/types";
import { Money } from "./money";
import { useStore } from "./store";

export function PortfolioProfit({ value, percent, currency }: {
  value: bigint;
  percent: number | null;
  currency: Currency;
}) {
  const { t, settings } = useStore();
  const Trend = value < 0 ? TrendDown : TrendUp;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 text-sm font-bold ${value < 0 ? "text-danger" : "text-success"}`}>
      <Trend size={16} weight="bold" aria-hidden />
      <Money value={value > 0 ? value : value * BigInt(-1)} currency={currency} sign={value < 0 ? "-" : value > 0 ? "+" : undefined} />
      {percent !== null && <span className="text-xs tabular-nums">{t.portfolio.profitPct(formatNumber(Math.abs(percent), settings.locale, 1))}</span>}
    </span>
  );
}

export function PortfolioTotals({ group, compact = false }: { group: PortfolioCurrencyTotal; compact?: boolean }) {
  const { settings, t } = useStore();
  const fa = settings.locale === "fa";
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-surface px-3 py-2.5">
      <span className="text-xs font-medium text-muted">
        {group.unavailableCount === 0
          ? t.portfolio.totalValue
          : fa ? "جمع ارزش دارایی‌های قیمت‌دار" : "Subtotal for holdings with prices"}
      </span>
      {group.valuedCount > 0 && (
        <Money value={group.valueMinor} currency={group.currency} className={compact ? "text-lg font-black" : "text-2xl font-black"}
          unitClassName="text-xs font-semibold text-muted" />
      )}
      {group.unavailableCount > 0 ? (
        <p className="text-xs text-muted">
          {fa ? "برای برخی دارایی‌ها قیمت قابل استفاده‌ای وجود ندارد." : "A compatible price is unavailable for some holdings."}
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted">{t.portfolio.profitLoss}</span>
          <PortfolioProfit value={group.profitMinor} percent={group.profitPct} currency={group.currency} />
        </div>
      )}
    </div>
  );
}

export function PortfolioRateStatus({ fetchedAt, stale }: { fetchedAt?: number; stale: boolean }) {
  const { settings } = useStore();
  const fa = settings.locale === "fa";
  if (!fetchedAt) return null;
  const stamp = new Date(fetchedAt);
  if (!Number.isFinite(stamp.getTime())) return null;
  return (
    <p className="text-xs text-muted">
      {stale ? (fa ? "قیمت‌های ذخیره‌شده" : "Cached prices") : (fa ? "آخرین دریافت قیمت" : "Prices last fetched")}
      {" · "}
      <time dateTime={stamp.toISOString()}>
        {new Intl.DateTimeFormat(fa ? "fa-IR" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(stamp)}
      </time>
    </p>
  );
}
