"use client";

import { useMemo, useState } from "react";
import { allCategoryIds, categoryLabel } from "@/lib/categories";
import { budgetHistory, budgetProgress, DEFAULT_BUDGET_THRESHOLDS } from "@/lib/budgets";
import { formatDateInput } from "@/lib/date-input";
import { todayKey } from "@/lib/dates";
import { moneyToMinor } from "@/lib/finance";
import { formatNumber, parseAmountInput } from "@/lib/format";
import type { Budget, BudgetPeriod, CategoryId } from "@/lib/types";
import { v2 } from "@/lib/v2-copy";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

export function BudgetsView() {
  const { t, settings, budgets, transactions, accounts, saveBudget, deleteBudget } = useStore();
  const words = v2[settings.locale];
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [period, setPeriod] = useState<BudgetPeriod>("monthly");
  const [category, setCategory] = useState<CategoryId | "">("");
  const [accountId, setAccountId] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const visible = useMemo(() => budgets.filter((budget) => showArchived || !budget.archived), [budgets, showArchived]);

  function parsedAmount() {
    const value = parseAmountInput(amount, settings.currency);
    const minor = value === null ? null : moneyToMinor(value, settings.currency);
    if (value === null || minor === null || minor <= 0) return null;
    return { value, minor };
  }

  async function create() {
    const money = parsedAmount();
    if (!name.trim() || !money) {
      setError(settings.locale === "fa" ? "نام و مبلغ معتبر بودجه را وارد کنید." : "Enter a valid budget name and amount.");
      return;
    }
    const now = stampNow();
    const budget: Budget = {
      id: `bdg_${now.toString(36)}`,
      name: name.trim(),
      amount: money.value,
      amountMinor: money.minor,
      currency: settings.currency,
      period,
      start: todayKey(),
      category: category || undefined,
      accountId: accountId || undefined,
      recurring: true,
      thresholds: [...DEFAULT_BUDGET_THRESHOLDS],
      createdAt: now,
      updatedAt: now,
    };
    if (await saveBudget(budget)) {
      setName("");
      setAmount("");
      setCategory("");
      setAccountId("");
      setError(null);
    }
  }

  async function update(budget: Budget) {
    const money = parsedAmount();
    if (!name.trim() || !money) return;
    await saveBudget({
      ...budget,
      name: name.trim(),
      amount: money.value,
      amountMinor: money.minor,
      period,
      category: category || undefined,
      accountId: accountId || undefined,
      updatedAt: stampNow(),
    });
    setEditing(null);
    setName("");
    setAmount("");
  }

  function beginEdit(budget: Budget) {
    setEditing(budget.id);
    setName(budget.name);
    setAmount(String(budget.amount));
    setPeriod(budget.period);
    setCategory(budget.category ?? "");
    setAccountId(budget.accountId ?? "");
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{words.budgets}</h1>
        <button type="button" className={`${secondaryButton} h-11 w-auto px-4 text-sm`} onClick={() => setShowArchived((value) => !value)}>
          {showArchived ? words.hideArchived : words.showArchived}
        </button>
      </div>
      <form className="grid gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={(event) => {
        event.preventDefault();
        const current = editing ? budgets.find((budget) => budget.id === editing) : null;
        void (current ? update(current) : create());
      }}>
        <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder={words.name} />
        <input className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={words.amount} inputMode="decimal" />
        <FieldSelect value={period} onChange={(event) => setPeriod(event.target.value as BudgetPeriod)}>
          <option value="monthly">{words.monthly}</option>
          <option value="weekly">{words.weekly}</option>
        </FieldSelect>
        <FieldSelect value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">{words.allCategories}</option>
          {allCategoryIds(settings.customCategories).filter((id) => id !== "transfer").map((id) => (
            <option key={id} value={id}>{categoryLabel(id, t.categories, settings.customCategories)}</option>
          ))}
        </FieldSelect>
        <FieldSelect value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">{words.allAccounts}</option>
          {accounts.filter((account) => !account.archived).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </FieldSelect>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <button className={primaryButton} type="submit">{editing ? words.save : words.createBudget}</button>
        {editing && <button className={secondaryButton} type="button" onClick={() => { setEditing(null); setName(""); setAmount(""); }}>{words.cancel}</button>}
      </form>
      {visible.map((budget) => {
        const progress = budgetProgress(budget, transactions, settings.locale, settings.currency);
        const history = budgetHistory(budget, transactions, settings.locale, settings.currency);
        const categorySpend = transactions.filter((tx) => tx.kind === "expense" && (!budget.category || tx.category === budget.category || tx.splits?.some((split) => split.category === budget.category)));
        return (
          <article key={budget.id} className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold">{budget.name}</h2>
                <p className="text-sm text-muted">{words.remaining}: <Money value={progress.remaining} /> · {words.daysLeft}: {formatNumber(progress.daysRemaining, settings.locale, 0)}</p>
                <p className="text-xs text-muted">{words.dailyAllowance}: <Money value={progress.dailyAllowance} /></p>
                {progress.state === "over" && <p className="text-xs font-semibold text-expense">{words.overspent}</p>}
                {progress.state === "watch" && <p className="text-xs font-semibold text-warning">{words.approaching}</p>}
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken">
              <div className={`h-full ${progress.state === "over" ? "bg-expense" : progress.state === "watch" ? "bg-warning" : "bg-brand"}`} style={{ width: `${Math.min(100, progress.ratio * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">{words.spent}: <Money value={progress.spent} /> · {formatNumber(categorySpend.length, settings.locale, 0)} {settings.locale === "fa" ? "تراکنش مرتبط" : "related rows"}</p>
            <div className="mt-3">
              <p className="text-xs font-semibold text-muted">{words.budgetHistory}</p>
              {history.map((row) => (
                <p key={row.periodStart} className="text-xs text-muted">
                  {formatDateInput(row.periodStart, settings.locale)} – {formatDateInput(row.periodEnd, settings.locale)} · {words.spent}: <Money value={row.spent} />
                </p>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => beginEdit(budget)}>{words.edit}</button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => {
                const now = stampNow();
                void saveBudget({ ...budget, id: `bdg_${now.toString(36)}`, name: `${budget.name} ۲`, createdAt: now, updatedAt: now, archived: false });
              }}>{words.duplicateBudget}</button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => void saveBudget({ ...budget, archived: !budget.archived, updatedAt: stampNow() })}>
                {budget.archived ? words.restore : words.archiveBudget}
              </button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => {
                if (confirm(words.confirmDelete)) void deleteBudget(budget.id);
              }}>{words.delete}</button>
            </div>
          </article>
        );
      })}
      {!visible.length && <p className="text-sm text-muted">{words.emptyBudgets}</p>}
    </div>
  );
}
