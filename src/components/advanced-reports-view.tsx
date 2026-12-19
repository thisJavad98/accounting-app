"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { parseDateInput } from "@/lib/date-input";
import { todayKey, weekStart } from "@/lib/dates";
import { canUsePlusFeature } from "@/lib/entitlements";
import { summarizeTransactions } from "@/lib/finance";
import { transactionsInDays } from "@/lib/monthly-finance";
import type { Currency, Transaction } from "@/lib/types";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { inputClass } from "./ui";

function Totals({
  label, rows, currency, incomeLabel, expenseLabel, emptyLabel,
}: {
  label: string;
  rows: Transaction[];
  currency: Currency;
  incomeLabel: string;
  expenseLabel: string;
  emptyLabel: string;
}) {
  const summary = summarizeTransactions(rows, currency)[0];
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
      <h2 className="font-bold">{label}</h2>
      {summary ? (
        <>
          <div className="flex justify-between text-sm"><span>{incomeLabel}</span><Money value={summary.minor.income} currency={summary.currency} /></div>
          <div className="flex justify-between text-sm"><span>{expenseLabel}</span><Money value={summary.minor.expenses} currency={summary.currency} /></div>
        </>
      ) : <p className="text-sm text-muted">{emptyLabel}</p>}
    </section>
  );
}

export function AdvancedReportsView() {
  const { t, settings, transactions, entitlement } = useStore();
  const today = todayKey();
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const plus = canUsePlusFeature("advancedReports", entitlement);
  const week = weekStart(today, settings.locale);
  const weekTx = transactionsInDays(transactions, week, today);
  const yearTx = transactions.filter((tx) => new Date(tx.at).getFullYear() === new Date().getFullYear() && !tx.smsBalanceOnly);
  const custom = useMemo(() => {
    const from = parseDateInput(fromText, settings.locale);
    const to = parseDateInput(toText, settings.locale);
    if (!from || !to) return [];
    return transactionsInDays(transactions, from, to);
  }, [fromText, toText, settings.locale, transactions]);

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/reports" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.reports}
      </AppLink>
      <h1 className="text-2xl font-black tracking-tight">{t.v2.advancedReports}</h1>
      {plus ? (
        <>
          <Totals label={t.v2.weekly} rows={weekTx} currency={settings.currency} incomeLabel={t.month.income} expenseLabel={t.reports.buys} emptyLabel={t.v2.insightsEmpty} />
          <Totals label={t.v2.annual} rows={yearTx} currency={settings.currency} incomeLabel={t.month.income} expenseLabel={t.reports.buys} emptyLabel={t.v2.insightsEmpty} />
          <section className="flex flex-col gap-3">
            <h2 className="font-bold">{t.v2.customRange}</h2>
            <input className={inputClass} value={fromText} onChange={(event) => setFromText(event.target.value)} placeholder={t.v2.fromDate} />
            <input className={inputClass} value={toText} onChange={(event) => setToText(event.target.value)} placeholder={t.v2.toDate} />
            {custom.length > 0 && <Totals label={t.v2.customRange} rows={custom} currency={settings.currency} incomeLabel={t.month.income} expenseLabel={t.reports.buys} emptyLabel={t.v2.insightsEmpty} />}
          </section>
        </>
      ) : (
        <PlusGate feature="advancedReports">
          <p className="text-sm text-muted">{t.v2.plusBody}</p>
        </PlusGate>
      )}
    </div>
  );
}
