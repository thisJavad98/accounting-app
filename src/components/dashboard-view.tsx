"use client";

import { Bank, Eye, EyeSlash, Plus, Wallet } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { budgetProgress } from "@/lib/budgets";
import { formatDateInput } from "@/lib/date-input";
import { addDays, dayKey, formatDayNumber, formatTime, monthDays, shiftMonth, todayKey } from "@/lib/dates";
import { summarizeTransactions } from "@/lib/finance";
import { formatNumber } from "@/lib/format";
import { goalProgress } from "@/lib/goals";
import { accountBalance, totalAccountBalance, totalBalanceHistory } from "@/lib/ledger";
import { netWorthSnapshot } from "@/lib/net-worth";
import { v2 } from "@/lib/v2-copy";
import { useLivePrices } from "@/lib/use-live-prices";
import { AppLink } from "./app-link";
import { LogoMark } from "./logo";
import { Money } from "./money";
import { useStore } from "./store";
import { TransactionRow } from "./transaction-row";
import { TransactionSearchLink } from "./transaction-search-link";
import { secondaryButton } from "./ui";

const CashflowChart = dynamic(() => import("./cashflow-chart").then((mod) => mod.CashflowChart), {
  ssr: false,
  loading: () => <div className="h-48 animate-pulse rounded-2xl bg-sunken" />,
});

export function DashboardView() {
  const {
    t, settings, transactions, accounts, holdings, budgets, goals, contributions, adjustments,
    setHideAmounts,
  } = useStore();
  const words = v2[settings.locale];
  const prices = useLivePrices(settings.currency);
  const today = todayKey();
  const monthTx = useMemo(() => {
    const days = new Set(monthDays(today, settings.locale));
    return transactions.filter((tx) => days.has(dayKey(new Date(tx.at))));
  }, [transactions, today, settings.locale]);
  const lastMonthTx = useMemo(() => {
    const start = shiftMonth(today, settings.locale, -1);
    const days = new Set(monthDays(start, settings.locale));
    return transactions.filter((tx) => days.has(dayKey(new Date(tx.at))));
  }, [transactions, today, settings.locale]);

  const current = summarizeTransactions(monthTx, settings.currency)[0];
  const previous = summarizeTransactions(lastMonthTx, settings.currency)[0];
  const balances = totalAccountBalance(accounts, transactions, adjustments, settings.currency);
  const mainBalance = balances.find((row) => row.currency === settings.currency) ?? balances[0];
  const worth = netWorthSnapshot({
    accounts, transactions, adjustments, holdings, prices: prices.prices, currency: settings.currency, pricesStale: prices.stale,
  });
  const activeBudgets = useMemo(
    () => budgets.filter((budget) => !budget.archived).map((budget) => budgetProgress(budget, transactions, settings.locale, settings.currency)),
    [budgets, transactions, settings.locale, settings.currency],
  );
  const activeGoals = useMemo(
    () => goals.filter((goal) => goal.status === "active").map((goal) => goalProgress(goal, contributions)),
    [goals, contributions],
  );
  const recent = useMemo(() => [...transactions].sort((a, b) => b.at - a.at).slice(0, 8), [transactions]);
  const spentBudget = activeBudgets.reduce((sum, row) => sum + row.spent, 0);
  const totalBudget = activeBudgets.reduce((sum, row) => sum + row.budget.amount, 0);
  const remainingBudget = activeBudgets.reduce((sum, row) => sum + row.remaining, 0);
  const daysLeft = activeBudgets.reduce((max, row) => Math.max(max, row.daysRemaining), 0);
  const warnings = activeBudgets.filter((row) => row.state === "watch" || row.state === "over" || row.state === "limit");
  const liveAccounts = accounts.filter((account) => !account.archived);
  const trendDays = Array.from({ length: 14 }, (_, index) => addDays(today, index - 13));
  const trend = liveAccounts.length ? totalBalanceHistory(accounts, transactions, adjustments, trendDays, settings.currency) : [];
  const trendMax = Math.max(1, ...trend.map((point) => Math.abs(point.balance)));
  const recordedAssets = worth.netWorth ?? worth.accounts;
  const priceStamp = prices.prices?.fetchedAt
    ? `${formatDateInput(dayKey(new Date(prices.prices.fetchedAt)), settings.locale)} ${formatTime(prices.prices.fetchedAt, settings.locale)}`
    : null;

  return (
    <div className="flex flex-col gap-4 px-4 pb-6 pt-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LogoMark className="size-9" />
          <div>
            <p className="text-xs text-muted">{t.appName}</p>
            <h1 className="text-xl font-bold">{words.overview}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <TransactionSearchLink />
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-full bg-sunken"
            onClick={() => setHideAmounts(!settings.hideAmounts)}
            aria-pressed={settings.hideAmounts === true}
            aria-label={settings.hideAmounts ? words.show : words.hide}
          >
            {settings.hideAmounts ? <EyeSlash size={20} /> : <Eye size={20} />}
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <article className="col-span-2 rounded-2xl bg-brand p-4 text-on-brand">
          <p className="text-sm opacity-80">{words.balance}</p>
          <p className="mt-1 text-2xl font-bold"><Money value={mainBalance?.amount ?? 0} currency={mainBalance?.currency ?? settings.currency} /></p>
          {mainBalance?.unknownOpening && <p className="mt-2 text-xs opacity-90">{words.unknownOpening}</p>}
        </article>
        <article className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">{words.income}</p>
          <Money value={current?.income ?? 0} sign="+" className="text-income" />
        </article>
        <article className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">{words.expenses}</p>
          <Money value={current?.expenses ?? 0} sign="-" className="text-expense" />
        </article>
        <article className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">{words.net}</p>
          <Money value={current?.net ?? 0} />
          <p className="mt-1 text-xs text-muted">{words.vsLast}: <Money value={(current?.net ?? 0) - (previous?.net ?? 0)} /></p>
        </article>
        <article className="rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">{words.estimatedSavings}</p>
          <Money value={Math.max(0, current?.net ?? 0)} />
        </article>
        <article className="col-span-2 rounded-2xl border border-line bg-surface p-3">
          <p className="text-xs text-muted">{words.netWorth}</p>
          <Money value={recordedAssets} />
          <p className="mt-1 text-xs text-muted">{words.netWorthHint}</p>
          {worth.estimated && <p className="mt-1 text-xs text-muted">{words.estimatedWorth}</p>}
          {(worth.assets === null || worth.stalePrices) && holdings.length > 0 && <p className="mt-1 text-xs text-muted">{words.stale}</p>}
          {priceStamp && (
            <p className="mt-1 text-xs text-muted">{settings.locale === "fa" ? "آخرین نرخ" : "Last price"}: {priceStamp}</p>
          )}
        </article>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{words.accounts}</h2>
          <AppLink href="/app/accounts" className="text-sm font-semibold text-brand">{words.accounts}</AppLink>
        </div>
        <div className="flex flex-col gap-2">
          {liveAccounts.slice(0, 4).map((account) => {
            const Glyph = account.type === "cash" ? Wallet : Bank;
            const row = accountBalance(account, transactions, adjustments, accounts, settings.currency);
            return (
              <AppLink key={account.id} href={`/app/accounts/${account.id}`} className="flex items-center justify-between rounded-xl bg-sunken px-3 py-3">
                <span className="inline-flex items-center gap-2 font-medium"><Glyph size={18} />{account.name}</span>
                <Money value={row.balance} currency={row.currency} />
              </AppLink>
            );
          })}
          {!liveAccounts.length && <p className="text-sm text-muted">{words.emptyAccounts}</p>}
          <AppLink href="/app/accounts" className={`${secondaryButton} h-11 text-sm`}><Plus size={16} />{words.addAccount}</AppLink>
        </div>
      </section>

      <CashflowChart />

      {trend.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <h2 className="mb-3 font-bold">{words.netWorthTrend}</h2>
          <div className="flex h-24 items-end gap-1" role="img" aria-label={words.netWorthTrend}>
            {trend.map((point) => (
              <div key={point.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="w-full rounded-t bg-brand" style={{ height: `${(Math.abs(point.balance) / trendMax) * 100}%` }} />
                <span className="truncate text-[10px] text-faint">{formatDayNumber(point.day, settings.locale)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{words.budgets}</h2>
          <AppLink href="/app/budgets" className="text-sm font-semibold text-brand">{words.plan}</AppLink>
        </div>
        {activeBudgets.length ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">{words.spent}: <Money value={spentBudget} /> / <Money value={totalBudget} /></p>
            <p className="text-sm text-muted">{words.remaining}: <Money value={remainingBudget} /> · {words.daysLeft}: {formatNumber(daysLeft, settings.locale, 0)}</p>
            {warnings.map((row) => (
              <p key={row.budget.id} className={`text-xs font-semibold ${row.state === "over" ? "text-expense" : "text-warning"}`}>
                {row.budget.name}: {row.state === "over" ? words.overspent : words.approaching}
              </p>
            ))}
            {activeBudgets.slice(0, 3).map((row) => (
              <div key={row.budget.id}>
                <div className="mb-1 flex justify-between text-sm"><span>{row.budget.name}</span><span>{formatNumber(Math.round(row.ratio * 100), settings.locale, 0)}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-sunken">
                  <div className={`h-full ${row.state === "over" ? "bg-expense" : row.state === "watch" ? "bg-warning" : "bg-brand"}`} style={{ width: `${Math.min(100, row.ratio * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-muted">{words.emptyBudgets}</p>}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{words.goals}</h2>
          <AppLink href="/app/goals" className="text-sm font-semibold text-brand">{words.goals}</AppLink>
        </div>
        {activeGoals.length ? activeGoals.slice(0, 3).map((row) => (
          <div key={row.goal.id} className="mb-3">
            <div className="mb-1 flex justify-between text-sm"><span>{row.goal.name}</span><span>{formatNumber(Math.round(row.ratio * 100), settings.locale, 0)}%</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-success" style={{ width: `${Math.min(100, row.ratio * 100)}%` }} /></div>
            <p className="mt-1 text-xs text-muted">{words.remaining}: <Money value={row.remaining} />{row.requiredMonthly !== null ? <> · {words.monthlyNeed}: <Money value={row.requiredMonthly} /></> : null}</p>
          </div>
        )) : <p className="text-sm text-muted">{words.emptyGoals}</p>}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="font-bold">{words.recent}</h2>
          <AppLink href="/app/transactions" className="text-sm font-semibold text-brand">{words.allTx}</AppLink>
        </div>
        <div className="flex flex-col gap-2">
          {recent.map((tx) => (
            <div key={tx.id}>
              <TransactionRow tx={tx} />
              <AppLink href={`/app/transactions/${tx.id}`} className="ms-14 text-xs font-semibold text-brand">{words.details}</AppLink>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
