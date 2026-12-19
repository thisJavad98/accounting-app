"use client";

import { CaretLeft, CaretRight, PiggyBank } from "@phosphor-icons/react";
import { useMemo } from "react";
import { summarizePortfolio } from "@/lib/portfolio";
import { useLivePrices } from "@/lib/use-live-prices";
import { AppLink } from "./app-link";
import { PortfolioRateStatus, PortfolioTotals } from "./portfolio-summary";
import { useStore } from "./store";

export function DailyPortfolioCard() {
  const { t, settings, holdings } = useStore();
  const Chevron = settings.locale === "fa" ? CaretLeft : CaretRight;
  const priceCurrency = settings.currency === "IRR" ? "IRR" : "IRT";
  const { prices, stale } = useLivePrices(priceCurrency);
  const summary = useMemo(() => summarizePortfolio(holdings, prices, settings.currency, priceCurrency),
    [holdings, prices, settings.currency, priceCurrency]);

  return (
    <AppLink
      href="/app/reports/savings"
      className="flex flex-col gap-3 rounded-2xl bg-sunken p-4 transition-transform active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <PiggyBank size={20} weight="duotone" aria-hidden />
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 className="text-xs font-bold tracking-wide text-muted">{t.portfolio.dayCardTitle}</h2>
            {holdings.length === 0 && <p className="text-sm text-muted">{t.portfolio.dayCardEmpty}</p>}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand px-3 py-1.5 text-xs font-bold text-on-brand">
          {t.portfolio.dayCardAction}
          <Chevron size={12} weight="bold" aria-hidden />
        </span>
      </div>
      {summary.groups.map((group) => <PortfolioTotals key={group.currency} group={group} compact />)}
      {holdings.some((holding) => holding.kind !== "cash") && <PortfolioRateStatus fetchedAt={prices?.fetchedAt} stale={stale} />}
    </AppLink>
  );
}
