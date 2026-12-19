"use client";

import { useEffect, useMemo } from "react";
import { canUsePlusFeature } from "@/lib/entitlements";
import { timestampNow } from "@/lib/format";
import { advancedPortfolio, monthlyValuationId } from "@/lib/portfolio-advanced";
import { useLivePrices } from "@/lib/use-live-prices";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";

export function PortfolioOverview() {
  const { t, settings, holdings, assetLots, valuations, entitlement, saveValuation } = useStore();
  const { prices } = useLivePrices(settings.currency);
  const plus = canUsePlusFeature("advancedPortfolio", entitlement);
  const overview = useMemo(
    () => advancedPortfolio({ holdings, lots: assetLots, valuations, prices, currency: settings.currency }),
    [holdings, assetLots, valuations, prices, settings.currency],
  );

  useEffect(() => {
    if (!plus || overview.totalValueMinor === null) return;
    const at = timestampNow();
    const id = monthlyValuationId(at, settings.currency);
    if (valuations.some((item) => item.id === id)) return;
    void saveValuation({
      id,
      at,
      currency: settings.currency,
      valueMinor: Number(overview.totalValueMinor),
      source: prices ? "market" : "manual",
    });
  }, [plus, overview.totalValueMinor, prices, saveValuation, settings.currency, valuations]);

  if (!holdings.length) return null;

  return (
    <section className="flex flex-col gap-3 px-5">
      <h2 className="font-bold">{t.v2.advancedAssets}</h2>
      <p className="text-xs leading-relaxed text-muted">{t.v2.liquidSeparate}</p>
      {!plus ? (
        <PlusGate feature="advancedPortfolio">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      ) : (
        <div className="flex flex-col gap-2 rounded-2xl bg-sunken p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">{t.portfolio.totalValue}</span>{overview.totalValueMinor === null ? <span>{t.v2.estimate}</span> : <Money value={overview.totalValueMinor} />}</div>
          <div className="flex justify-between"><span className="text-muted">{t.v2.acquisitionCost}</span><Money value={overview.totalCostMinor} /></div>
          <div className="flex justify-between"><span className="text-muted">{t.v2.realized}</span><Money value={overview.realizedMinor} /></div>
          <div className="flex justify-between"><span className="text-muted">{t.v2.unrealized}</span>{overview.unrealizedMinor === null ? <span>{t.v2.estimate}</span> : <Money value={overview.unrealizedMinor} />}</div>
          {overview.rows.map((row) => (
            <div key={row.holding.id} className="flex justify-between text-xs text-muted">
              <span>{row.holding.label ?? t.portfolio.kinds[row.holding.kind]} · {row.pricedAutomatically ? t.v2.autoPriced : t.v2.manualPriced}</span>
              <span>{row.allocationPct === null ? "—" : `${row.allocationPct}%`}</span>
            </div>
          ))}
          {overview.missingHistory && <p className="text-xs text-muted">{t.v2.missingHistory}</p>}
          {overview.stalePrices && <p className="text-xs text-muted">{t.v2.stalePrices}</p>}
          {overview.history.length > 0 && (
            <ul className="flex flex-col gap-1">
              {overview.history.slice(-6).map((point) => (
                <li key={point.id} className="flex justify-between text-xs">
                  <span>{new Date(point.at).toLocaleDateString(settings.locale === "fa" ? "fa-IR" : "en-US")}</span>
                  <Money value={point.valueMinor} currency={point.currency} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
