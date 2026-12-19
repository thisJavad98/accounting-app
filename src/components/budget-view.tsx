"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { budgetProgress, currentMonthBudget, spendingPaceWarning } from "@/lib/budgets";
import { categoryLabel } from "@/lib/categories";
import { monthDays, monthParts, monthStart, shiftMonth, todayKey, weekStart } from "@/lib/dates";
import { canCreateBudget, canUsePlusFeature } from "@/lib/entitlements";
import { moneyToMinor, summarizeTransactions } from "@/lib/finance";
import { newId, parseAmountInput, timestampNow } from "@/lib/format";
import type { CategoryId } from "@/lib/types";
import { AppLink } from "./app-link";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

export function BudgetView() {
  const { t, settings, transactions, budgets, entitlement, saveBudget } = useStore();
  const locale = settings.locale;
  const today = todayKey();
  const { year, month } = monthParts(today, locale);
  const start = monthStart(year, month, locale);
  const current = currentMonthBudget(budgets, start);
  const progress = current ? budgetProgress(current, transactions, locale, today) : null;
  const extras = budgets.filter((budget) => budget.id !== current?.id && (budget.start === start || budget.start === weekStart(today, locale)));
  const [amountText, setAmountText] = useState("");
  const [thresholdText, setThresholdText] = useState(String(current?.alertThreshold ?? 80));
  const [category, setCategory] = useState<CategoryId>("grocery");
  const [categoryAmount, setCategoryAmount] = useState("");
  const [weekAmount, setWeekAmount] = useState("");
  const days = monthDays(today, locale);
  const elapsed = Math.max(1, days.indexOf(today) + 1);
  const pace = progress ? spendingPaceWarning(progress.spentMinor, BigInt(current!.amountMinor), elapsed, days.length) : false;
  const previousStart = shiftMonth(today, locale, -1);
  const previousDays = new Set(monthDays(previousStart, locale));
  const previousSpent = summarizeTransactions(transactions.filter((tx) => {
    if (tx.smsBalanceOnly || tx.kind !== "expense") return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return previousDays.has(key);
  }), settings.currency)[0]?.minor.expenses ?? BigInt(0);

  async function saveOverall() {
    const amount = parseAmountInput(amountText, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (amount === null || minor === null || minor <= 0) return;
    if (!canCreateBudget(budgets, { period: "month" }, entitlement) && !current) return;
    const threshold = Number(thresholdText);
    const now = timestampNow();
    await saveBudget({
      id: current?.id ?? newId(),
      period: "month",
      start,
      amount,
      amountMinor: minor,
      currency: settings.currency,
      alertThreshold: Number.isFinite(threshold) && threshold >= 1 && threshold <= 100 ? threshold : 80,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    });
  }

  async function saveExtra(period: "month" | "week", amountTextValue: string, extraCategory?: CategoryId) {
    if (!canCreateBudget(budgets, { period, category: extraCategory }, entitlement)) return;
    const amount = parseAmountInput(amountTextValue, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (amount === null || minor === null || minor <= 0) return;
    const now = timestampNow();
    await saveBudget({
      id: newId(),
      period,
      start: period === "week" ? weekStart(today, locale) : start,
      amount,
      amountMinor: minor,
      currency: settings.currency,
      category: extraCategory,
      alertThreshold: 80,
      createdAt: now,
      updatedAt: now,
    });
  }

  async function copyNext() {
    if (!canUsePlusFeature("weeklyBudget", entitlement)) return;
    const nextStart = shiftMonth(start, locale, 1);
    const now = timestampNow();
    for (const budget of budgets.filter((item) => item.start === start || item.period === "week")) {
      await saveBudget({
        ...budget,
        id: newId(),
        start: budget.period === "week" ? weekStart(nextStart, locale) : nextStart,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/reports" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.reports}
      </AppLink>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.v2.budget}</h1>
        <p className="text-sm leading-relaxed text-muted">{t.v2.budgetHint}</p>
      </header>

      {progress && current ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted">{t.v2.spent}</span>
            <Money value={progress.spentMinor} currency={current.currency} className="font-bold" />
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, progress.usedPercent)}%` }} />
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted">{t.v2.remaining}</p>
              <Money value={progress.remainingMinor} currency={current.currency} className="font-bold" />
            </div>
            <div>
              <p className="text-muted">{t.v2.daysLeft}</p>
              <p className="font-bold">{progress.daysRemaining}</p>
            </div>
          </div>
          {progress.exceeded && <p className="text-sm font-medium text-danger">{t.v2.exceeded}</p>}
          {progress.approaching && <p className="text-sm font-medium text-brand-ink">{t.v2.approaching}</p>}
          {pace && <p className="text-sm text-muted">{t.v2.pace}</p>}
          {progress.mixedCurrency && <p className="text-sm text-muted">{t.v2.mixedCurrency}</p>}
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-line px-5 py-7 text-sm text-muted">{t.v2.budgetEmpty}</p>
      )}

      {previousSpent > BigInt(0) && (
        <section className="flex items-center justify-between rounded-2xl bg-sunken px-4 py-3 text-sm">
          <span className="text-muted">{t.v2.vsPrevious}</span>
          <Money value={previousSpent} currency={settings.currency} className="font-semibold" />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <label className="text-sm font-semibold" htmlFor="budget-amount">{t.v2.setBudget}</label>
        <input id="budget-amount" className={inputClass} inputMode="decimal" value={amountText} onChange={(event) => setAmountText(event.target.value)} />
        <label className="text-sm font-semibold" htmlFor="budget-threshold">{t.v2.threshold}</label>
        <input id="budget-threshold" className={inputClass} inputMode="numeric" value={thresholdText} onChange={(event) => setThresholdText(event.target.value)} />
        <button type="button" className={primaryButton} onClick={() => void saveOverall()}>{t.v2.setBudget}</button>
      </section>

      {extras.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {extras.map((budget) => {
            const item = budgetProgress(budget, transactions, locale, today);
            return (
              <li key={budget.id} className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-bold">{budget.category ? categoryLabel(budget.category, t.categories, settings.customCategories) : budget.period === "week" ? t.v2.weekly : t.v2.budget}</span>
                  <span className="text-muted">{Math.round(item.usedPercent)}%</span>
                </div>
                <Money value={item.spentMinor} currency={budget.currency} className="font-semibold" />
              </li>
            );
          })}
        </ul>
      )}

      {canUsePlusFeature("categoryBudgets", entitlement) ? (
        <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
          <h2 className="font-bold">{t.v2.advancedBudget}</h2>
          <FieldSelect value={category} onChange={(event) => setCategory(event.target.value)} aria-label={t.v2.category}>
            {Object.entries(t.categories).filter(([id]) => id !== "transfer" && id !== "salary").map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </FieldSelect>
          <input className={inputClass} inputMode="decimal" value={categoryAmount} onChange={(event) => setCategoryAmount(event.target.value)} placeholder={t.v2.categoryBudget} />
          <button type="button" className={secondaryButton} onClick={() => void saveExtra("month", categoryAmount, category)}>{t.v2.categoryBudget}</button>
          <input className={inputClass} inputMode="decimal" value={weekAmount} onChange={(event) => setWeekAmount(event.target.value)} placeholder={t.v2.weekly} />
          <button type="button" className={secondaryButton} onClick={() => void saveExtra("week", weekAmount)}>{t.v2.weekly}</button>
          <button type="button" className={secondaryButton} onClick={() => void copyNext()}>{t.v2.copyBudget}</button>
        </section>
      ) : (
        <PlusGate feature="categoryBudgets">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      )}
    </div>
  );
}

export function DailyBudgetHint() {
  const { t, settings, transactions, budgets } = useStore();
  const today = todayKey();
  const { year, month } = monthParts(today, settings.locale);
  const current = currentMonthBudget(budgets, monthStart(year, month, settings.locale));
  const progress = useMemo(
    () => current ? budgetProgress(current, transactions, settings.locale, today) : null,
    [current, transactions, settings.locale, today],
  );
  if (!progress || !current) return null;
  return (
    <AppLink href="/app/reports/budget" className="flex items-center justify-between gap-3 rounded-2xl bg-sunken px-4 py-3">
      <span className="text-sm font-semibold">{t.v2.budget}</span>
      <span className="text-sm text-muted">{Math.round(progress.usedPercent)}%</span>
    </AppLink>
  );
}
