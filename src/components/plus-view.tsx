"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useState } from "react";
import { PLUS_PRICING, type PlusPlanId } from "@/lib/plus-config";
import { formatNumber } from "@/lib/format";
import { AppLink } from "./app-link";
import { entitlementLabel } from "./plus-gate";
import { useStore } from "./store";
import { chipClass, primaryButton, secondaryButton } from "./ui";

function PreviewCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { t } = useStore();
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">{title}</h2>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-ink">{t.v2.illustrative}</span>
      </div>
      {children}
    </section>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

export function PlusView() {
  const { t, settings, entitlement, refreshPlus } = useStore();
  const [plan, setPlan] = useState<PlusPlanId>("monthly");
  const [message, setMessage] = useState<string | null>(null);
  const locale = settings.locale;
  const price = plan === "yearly" ? PLUS_PRICING.yearlyIrt : PLUS_PRICING.monthlyIrt;
  const rows = [
    [t.v2.featureBudgets, t.v2.one, t.v2.many],
    [t.v2.featureGoals, t.v2.one, t.v2.many],
    [t.v2.planPlanning, t.v2.notIncluded, t.v2.included],
    [t.v2.planInsights, t.v2.notIncluded, t.v2.included],
    [t.v2.planAssets, t.v2.notIncluded, t.v2.included],
    [t.v2.featureReports, t.v2.notIncluded, t.v2.included],
  ] as const;

  async function checkout() {
    const response = await fetch("/api/plus/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan, accountId: "local" }),
    });
    const body = await response.json() as { status: string; reason?: string; checkoutId?: string };
    if (body.status === "disabled") setMessage(t.v2.checkoutDisabled);
    else if (body.status === "pending" && body.checkoutId) {
      const complete = await fetch("/api/plus/sandbox/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checkoutId: body.checkoutId, plan, eventId: body.checkoutId }),
      });
      if (complete.ok) {
        await refreshPlus();
        setMessage(t.v2.sandbox);
      } else setMessage(t.v2.checkoutDisabled);
    } else setMessage(t.v2.checkoutDisabled);
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/settings" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.settings}
      </AppLink>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.v2.plus}</h1>
        <p className="text-sm leading-relaxed text-muted">{t.v2.plusIntro}</p>
        <p className="text-sm font-semibold">{entitlementLabel(entitlement.status, t)}</p>
      </header>

      <PreviewCard title={t.v2.planPlanning}>
        <p className="text-sm leading-relaxed text-muted">{t.v2.planPlanningBody}</p>
        <div className="rounded-2xl bg-surface p-3 text-sm">
          <PreviewRow label={t.v2.chequeOut} value={formatNumber(12_000_000, locale)} />
          <PreviewRow label={t.v2.rent} value={formatNumber(18_000_000, locale)} />
          <PreviewRow label={t.v2.installment} value={formatNumber(4_500_000, locale)} />
          <div className="mt-2 text-muted">
            <PreviewRow label={t.v2.availableFunds} value={formatNumber(30_000_000, locale)} />
            <PreviewRow label={t.v2.upcomingTotal} value={formatNumber(34_500_000, locale)} />
          </div>
          <p className="mt-2 text-sm font-semibold text-danger">{t.v2.fundsShortfall}</p>
        </div>
      </PreviewCard>

      <PreviewCard title={t.v2.planInsights}>
        <p className="text-sm leading-relaxed text-muted">{t.v2.planInsightsBody}</p>
        <div className="rounded-2xl bg-surface p-3 text-sm">
          <PreviewRow label={t.v2.vsPrevious} value={locale === "fa" ? "+۱۲٪" : "+12%"} />
          <div className="mt-2 h-16 rounded-xl bg-sunken">
            <div className="flex h-full items-end gap-1 px-2 pb-2">
              {[40, 55, 48, 70, 62, 58].map((height, index) => (
                <span key={index} className="flex-1 rounded-t bg-brand/70" style={{ height: `${height}%` }} />
              ))}
            </div>
          </div>
          <div className="mt-2">
            <PreviewRow label={t.v2.forecast} value={formatNumber(22_400_000, locale)} />
            <PreviewRow label={t.v2.availableToSpend} value={formatNumber(6_800_000, locale)} />
          </div>
          <p className="mt-2 text-xs text-muted">{t.v2.reduction}: {locale === "fa" ? "خوراک بیرون" : "Eating out"}</p>
        </div>
      </PreviewCard>

      <PreviewCard title={t.v2.planAssets}>
        <p className="text-sm leading-relaxed text-muted">{t.v2.planAssetsBody}</p>
        <div className="rounded-2xl bg-surface p-3 text-sm">
          <PreviewRow label={t.portfolio.totalValue} value={formatNumber(86_200_000, locale)} />
          <PreviewRow label={t.portfolio.profitLoss} value={`+${formatNumber(4_150_000, locale)}`} />
          <div className="mt-2 text-muted">
            <PreviewRow label={t.portfolio.kinds.gold} value={locale === "fa" ? "۴۸٪" : "48%"} />
            <PreviewRow label={t.portfolio.kinds.usd} value={locale === "fa" ? "۲۲٪" : "22%"} />
            <PreviewRow label={t.portfolio.kinds.cash} value={locale === "fa" ? "۳۰٪" : "30%"} />
          </div>
          <div className="mt-2 h-12 rounded-xl bg-sunken">
            <div className="flex h-full items-end gap-1 px-2 pb-2">
              {[50, 54, 53, 60, 66].map((height, index) => (
                <span key={index} className="flex-1 rounded-t bg-brand/60" style={{ height: `${height}%` }} />
              ))}
            </div>
          </div>
        </div>
      </PreviewCard>

      <section className="overflow-hidden rounded-2xl bg-sunken">
        <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-4 py-3 text-xs font-bold text-muted">
          <span />
          <span>{t.v2.compareFree}</span>
          <span>{t.v2.comparePlus}</span>
        </div>
        {rows.map(([label, free, plus]) => (
          <div key={label} className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-t border-line px-4 py-3 text-sm">
            <span className="font-semibold">{label}</span>
            <span className="text-muted">{free}</span>
            <span>{plus}</span>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
        <div className="flex gap-2">
          <button type="button" aria-pressed={plan === "monthly"} className={chipClass(plan === "monthly")} onClick={() => setPlan("monthly")}>{t.v2.monthly}</button>
          <button type="button" aria-pressed={plan === "yearly"} className={chipClass(plan === "yearly")} onClick={() => setPlan("yearly")}>{t.v2.yearly}</button>
        </div>
        <p className="text-2xl font-black">{formatNumber(price, locale)} {t.currencies.IRT}</p>
        <p className="text-sm text-muted">{plan === "yearly" ? t.v2.durationYearly : t.v2.durationMonthly}</p>
        <p className="text-sm text-muted">{t.v2.noRenewal}</p>
        <p className="text-sm text-muted">{t.v2.dataSafe}</p>
        <p className="text-sm text-muted">{t.v2.coreFree}</p>
        <button type="button" className={primaryButton} onClick={() => void checkout()}>{t.v2.upgrade}</button>
        <button type="button" className={secondaryButton} onClick={() => void refreshPlus()}>{t.v2.restore}</button>
        {entitlement.status === "plus-active" && <p className="text-sm font-semibold">{t.v2.managePlus}</p>}
        {message && <p className="text-sm text-muted">{message}</p>}
      </section>
      <AppLink href="/app/settings/rules" className={`${secondaryButton} h-12 text-sm`}>{t.v2.rules}</AppLink>
      <AppLink href="/app/reports/advanced" className={`${secondaryButton} h-12 text-sm`}>{t.v2.advancedReports}</AppLink>
    </div>
  );
}
