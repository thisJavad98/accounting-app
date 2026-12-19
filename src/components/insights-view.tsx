"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { currentMonthBudget } from "@/lib/budgets";
import { categoryLabel } from "@/lib/categories";
import { collectObligations } from "@/lib/commitments";
import { monthDays, monthParts, monthStart, shiftMonth, todayKey, type DayKey } from "@/lib/dates";
import { canUsePlusFeature } from "@/lib/entitlements";
import { moneyToMinor, summarizeTransactions } from "@/lib/finance";
import { parseAmountInput } from "@/lib/format";
import { evaluateFunding } from "@/lib/funding";
import { availableToSpend, simulatePurchase, spendingForecast } from "@/lib/forecast";
import { advancedInsights, basicInsights } from "@/lib/insights";
import { annualWrapped, monthlyWrapped, privacySafeShareText } from "@/lib/wrapped";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { chipClass, inputClass, primaryButton, secondaryButton } from "./ui";

export function InsightsView() {
  const store = useStore();
  const {
    t, settings, transactions, budgets, goals, goalEvents, entitlement, commitments, scheduledPayments, recurringRules, debts, accounts, holdings,
  } = store;
  const locale = settings.locale;
  const today = todayKey();
  const [period, setPeriod] = useState<DayKey>(today);
  const { year, month } = monthParts(period, locale);
  const budget = currentMonthBudget(budgets, monthStart(year, month, locale));
  const plus = canUsePlusFeature("smartInsights", entitlement);
  const obligations = useMemo(() => collectObligations({
    commitments, scheduledPayments, recurringRules, debts, horizonDays: 45,
  }), [commitments, scheduledPayments, recurringRules, debts]);
  const funding = useMemo(() => evaluateFunding({
    transactions, accounts, holdings, obligations, currency: settings.currency,
  }), [transactions, accounts, holdings, obligations, settings.currency]);
  const forecast = useMemo(() => spendingForecast({
    transactions, obligations, locale, currency: settings.currency, today: period,
  }), [transactions, obligations, locale, settings.currency, period]);
  const spend = useMemo(() => availableToSpend({
    funding, budget, transactions, goals, goalEvents, locale, today: period,
  }), [funding, budget, transactions, goals, goalEvents, locale, period]);
  const basic = useMemo(
    () => basicInsights({ transactions, locale, currency: settings.currency, budget, today: period }),
    [transactions, locale, settings.currency, budget, period],
  );
  const advanced = useMemo(
    () => advancedInsights({
      transactions, locale, currency: settings.currency, budget, goals, goalEvents, today: period,
      availableFundsMinor: funding.availableMinor, upcomingMinor: funding.upcomingOutMinor,
    }),
    [transactions, locale, settings.currency, budget, goals, goalEvents, period, funding],
  );
  const days = monthDays(period, locale);
  const monthTx = transactions.filter((tx) => {
    if (tx.smsBalanceOnly) return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return days.includes(key);
  });
  const summary = summarizeTransactions(monthTx, settings.currency)[0];
  const previousDays = monthDays(shiftMonth(period, locale, -1), locale);
  const previousTx = transactions.filter((tx) => {
    if (tx.smsBalanceOnly || tx.kind !== "expense") return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return previousDays.includes(key);
  });
  const previous = summarizeTransactions(previousTx, settings.currency)[0];
  const unnecessary = monthTx.filter((tx) => tx.kind === "expense" && tx.unnecessary);
  const wrapped = monthlyWrapped(transactions, locale, settings.currency, period);
  const yearly = annualWrapped(transactions, settings.currency);
  const [showAmounts, setShowAmounts] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [simText, setSimText] = useState("");
  const [sim, setSim] = useState<ReturnType<typeof simulatePurchase> | null>(null);
  const plusWrapped = canUsePlusFeature("plusWrapped", entitlement);

  function makePreview() {
    if (!wrapped) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#c8440f";
    ctx.font = "bold 64px Vazirmatn, sans-serif";
    ctx.fillText(locale === "fa" ? "دخل" : "Dakhl", 80, 140);
    ctx.fillStyle = "#18181b";
    ctx.font = "36px Vazirmatn, sans-serif";
    ctx.fillText(privacySafeShareText(wrapped, locale, showAmounts), 80, 240);
    if (wrapped.topCategory) {
      ctx.fillText(categoryLabel(wrapped.topCategory, t.categories, settings.customCategories), 80, 310);
    }
    setPreview(canvas.toDataURL("image/png"));
  }

  function runSim() {
    const amount = parseAmountInput(simText, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (minor === null || minor <= 0) return;
    setSim(simulatePurchase({ amountMinor: BigInt(minor), spend, funding }));
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/reports" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.reports}
      </AppLink>
      <h1 className="text-2xl font-black tracking-tight">{t.v2.insightsPlus}</h1>

      {!plus ? (
        <PlusGate feature="smartInsights">
          <p className="text-sm text-muted">{t.v2.plusBody}</p>
        </PlusGate>
      ) : (
        <>
          <div className="flex gap-2">
            <button type="button" className={chipClass(period === today)} onClick={() => setPeriod(today)}>{t.v2.monthly}</button>
            <button type="button" className={chipClass(period !== today)} onClick={() => setPeriod(shiftMonth(today, locale, -1))}>{t.v2.previousMonth}</button>
          </div>

          <section className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-sunken p-4">
              <p className="text-xs text-muted">{t.month.income}</p>
              <Money value={summary?.minor.income ?? BigInt(0)} currency={settings.currency} className="font-bold" />
            </div>
            <div className="rounded-2xl bg-sunken p-4">
              <p className="text-xs text-muted">{t.reports.buys}</p>
              <Money value={summary?.minor.expenses ?? BigInt(0)} currency={settings.currency} className="font-bold" />
            </div>
          </section>

          {previous && previous.minor.expenses > BigInt(0) ? (
            <p className="text-sm text-muted">
              {t.v2.spendingChange}: <Money value={(summary?.minor.expenses ?? BigInt(0)) - previous.minor.expenses} currency={settings.currency} />
            </p>
          ) : (
            <p className="text-sm text-muted">{t.v2.incompleteHistory}</p>
          )}

          {summary && [...summary.categoryExpenses].length > 0 && (
            <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
              <h2 className="font-bold">{t.v2.topCategory}</h2>
              {[...summary.categoryExpenses].sort((a, b) => (a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1)).slice(0, 3).map(([category, amount]) => (
                <div key={category} className="flex justify-between text-sm">
                  <span>{categoryLabel(category, t.categories, settings.customCategories)}</span>
                  <Money value={amount} currency={settings.currency} />
                </div>
              ))}
            </section>
          )}

          {unnecessary.length > 0 && (
            <section className="rounded-2xl bg-sunken p-4 text-sm">
              <p className="font-bold">{t.v2.reduction}</p>
              <Money value={unnecessary.reduce((total, tx) => total + BigInt(tx.amountMinor ?? moneyToMinor(tx.amount, tx.originalCurrency ?? settings.currency) ?? 0), BigInt(0))} currency={settings.currency} />
            </section>
          )}

          <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
            <h2 className="font-bold">{t.v2.forecast}</h2>
            <p className="text-xs text-muted">{t.v2.estimate} · {t.v2.notAdvice}</p>
            <div className="flex justify-between text-sm"><span>{t.v2.recordedSpend}</span><Money value={forecast.recordedMinor} /></div>
            <div className="flex justify-between text-sm"><span>{t.v2.confirmedCommitments}</span><Money value={forecast.committedMinor} /></div>
            <div className="flex justify-between text-sm"><span>{t.v2.estimatedSpend}</span><Money value={forecast.estimatedMinor} /></div>
          </section>

          <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
            <h2 className="font-bold">{t.v2.availableToSpend}</h2>
            <p className="text-xs text-muted">{t.v2.notAdvice}</p>
            {spend.allowanceMinor < BigInt(0) ? (
              <div className="flex justify-between text-sm text-danger"><span>{t.v2.shortfall}</span><Money value={spend.shortfallMinor} /></div>
            ) : (
              <Money value={spend.allowanceMinor} className="text-xl font-black" />
            )}
            <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.dailyAllowance}</span><Money value={spend.dailyMinor} /></div>
          </section>

          <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
            <h2 className="font-bold">{t.v2.purchaseSim}</h2>
            <p className="text-xs text-muted">{t.v2.simHint}</p>
            <input className={inputClass} inputMode="decimal" value={simText} onChange={(event) => setSimText(event.target.value)} placeholder={t.v2.target} />
            <button type="button" className={secondaryButton} onClick={runSim}>{t.v2.simulate}</button>
            {sim && (
              <div className="flex flex-col gap-1 text-sm">
                <div className="flex justify-between"><span>{t.v2.availableFunds}</span><Money value={sim.availableAfterMinor} /></div>
                <div className="flex justify-between"><span>{t.v2.availableToSpend}</span><Money value={sim.allowanceAfterMinor} /></div>
                {sim.budgetAfterMinor !== null && <div className="flex justify-between"><span>{t.v2.budget}</span><Money value={sim.budgetAfterMinor} /></div>}
                <div className="flex justify-between"><span>{t.v2.upcomingTotal}</span><Money value={sim.obligationsMinor} /></div>
                <div className="flex justify-between"><span>{t.v2.featureGoals}</span><Money value={sim.savingsMinor} /></div>
                {sim.shortfallMinor > BigInt(0) && <div className="flex justify-between text-danger"><span>{t.v2.shortfall}</span><Money value={sim.shortfallMinor} /></div>}
              </div>
            )}
          </section>

          {basic.length + advanced.length > 0 && (
            <ul className="flex flex-col gap-2.5">
              {[...basic, ...advanced].map((insight) => (
                <li key={insight.id} className="rounded-2xl bg-sunken p-4 text-sm leading-relaxed">
                  {insight.estimate && <span className="mb-1 block text-xs font-bold text-muted">{t.v2.estimate}</span>}
                  {locale === "fa" ? insight.fa : insight.en}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
        <h2 className="font-bold">{t.v2.wrapped}</h2>
        {!wrapped ? (
          <p className="text-sm text-muted">{t.v2.wrappedEmpty}</p>
        ) : (
          <>
            <p className="text-sm text-muted">{t.v2.shareHidden}</p>
            <div className="flex justify-between text-sm"><span>{t.month.income}</span><Money value={wrapped.income} currency={wrapped.currency} /></div>
            <div className="flex justify-between text-sm"><span>{t.reports.buys}</span><Money value={wrapped.expenses} currency={wrapped.currency} /></div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showAmounts} onChange={(event) => setShowAmounts(event.target.checked)} />
              {t.v2.showAmounts}
            </label>
            <button type="button" className={secondaryButton} onClick={makePreview}>{t.v2.previewShare}</button>
            {preview && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt={t.v2.previewShare} className="rounded-2xl border border-line" />
              </>
            )}
          </>
        )}
        {plusWrapped && yearly ? (
          <div className="flex flex-col gap-2">
            <p className="font-semibold">{t.v2.annual}</p>
            <div className="flex justify-between text-sm"><span>{t.month.income}</span><Money value={yearly.income} currency={yearly.currency} /></div>
            <div className="flex justify-between text-sm"><span>{t.reports.buys}</span><Money value={yearly.expenses} currency={yearly.currency} /></div>
          </div>
        ) : plusWrapped ? (
          <p className="text-sm text-muted">{t.v2.wrappedEmpty}</p>
        ) : null}
      </section>
      <AppLink href="/app/reports/budget" className={`${primaryButton} h-12 text-sm`}>{t.v2.budget}</AppLink>
    </div>
  );
}
