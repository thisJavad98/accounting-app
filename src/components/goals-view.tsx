"use client";

import { useState } from "react";
import { parseDateInput, formatDateInput } from "@/lib/date-input";
import { moneyToMinor } from "@/lib/finance";
import { parseAmountInput } from "@/lib/format";
import { contributionDelta, goalProgress } from "@/lib/goals";
import type { GoalKind, SavingsGoal } from "@/lib/types";
import { v2 } from "@/lib/v2-copy";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { inputClass, primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

export function GoalsView() {
  const { settings, goals, contributions, accounts, saveGoal, saveContribution } = useStore();
  const words = v2[settings.locale];
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [starting, setStarting] = useState("");
  const [kind, setKind] = useState<GoalKind>("custom");
  const [targetDate, setTargetDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function parsed(text: string) {
    const value = parseAmountInput(text, settings.currency);
    const minor = value === null ? null : moneyToMinor(value, settings.currency);
    if (value === null || minor === null || minor <= 0) return null;
    return { value, minor };
  }

  function parsedStart(text: string) {
    if (!text.trim()) return { value: 0, minor: 0 };
    const value = parseAmountInput(text, settings.currency);
    const minor = value === null ? null : moneyToMinor(value, settings.currency);
    if (value === null || minor === null || minor < 0) return null;
    return { value, minor };
  }

  async function create() {
    const money = parsed(target);
    const start = parsedStart(starting);
    if (!name.trim() || !money || !start) {
      setError(settings.locale === "fa" ? "نام و مبلغ هدف را وارد کنید." : "Enter a goal name and amount.");
      return;
    }
    const date = targetDate.trim() ? parseDateInput(targetDate, settings.locale) : undefined;
    if (targetDate.trim() && !date) {
      setError(settings.locale === "fa" ? "تاریخ هدف معتبر نیست." : "Enter a valid target date.");
      return;
    }
    const now = stampNow();
    const goal: SavingsGoal = {
      id: `goal_${now.toString(36)}`,
      name: name.trim(),
      kind,
      targetAmount: money.value,
      targetAmountMinor: money.minor,
      startingAmount: start.value,
      startingAmountMinor: start.minor,
      currency: settings.currency,
      targetDate: date ?? undefined,
      accountId: accountId || undefined,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    if (await saveGoal(goal)) {
      setName("");
      setTarget("");
      setStarting("");
      setTargetDate("");
      setAccountId("");
      setError(null);
    }
  }

  async function update(goal: SavingsGoal) {
    const money = parsed(target);
    const start = parsedStart(starting);
    if (!name.trim() || !money || !start) return;
    const date = targetDate.trim() ? parseDateInput(targetDate, settings.locale) : undefined;
    await saveGoal({
      ...goal,
      name: name.trim(),
      kind,
      targetAmount: money.value,
      targetAmountMinor: money.minor,
      startingAmount: start.value,
      startingAmountMinor: start.minor,
      targetDate: date ?? undefined,
      accountId: accountId || undefined,
      updatedAt: stampNow(),
    });
    setEditing(null);
    setName("");
    setTarget("");
    setStarting("");
  }

  async function move(goal: SavingsGoal, direction: "add" | "withdraw") {
    const money = parsed(amount[goal.id] ?? "");
    if (!money) return;
    const stamp = stampNow();
    await saveContribution({
      id: `gc_${stamp.toString(36)}`,
      goalId: goal.id,
      amount: contributionDelta(money.value, direction),
      amountMinor: contributionDelta(money.minor, direction),
      currency: goal.currency,
      at: stamp,
      mode: "allocate",
      createdAt: stamp,
    });
    setAmount((current) => ({ ...current, [goal.id]: "" }));
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <h1 className="text-2xl font-bold">{words.goals}</h1>
      <p className="text-sm text-muted">{words.allocateHint}</p>
      <form className="grid gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={(event) => {
        event.preventDefault();
        const current = editing ? goals.find((goal) => goal.id === editing) : null;
        void (current ? update(current) : create());
      }}>
        <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder={words.name} />
        <input className={inputClass} value={target} onChange={(event) => setTarget(event.target.value)} placeholder={words.amount} inputMode="decimal" />
        <input className={inputClass} value={starting} onChange={(event) => setStarting(event.target.value)} placeholder={words.startingAmount} inputMode="decimal" />
        <FieldSelect value={kind} onChange={(event) => setKind(event.target.value as GoalKind)}>
          <option value="emergency">{settings.locale === "fa" ? "صندوق اضطراری" : "Emergency fund"}</option>
          <option value="travel">{settings.locale === "fa" ? "سفر" : "Travel"}</option>
          <option value="vehicle">{settings.locale === "fa" ? "خودرو" : "Vehicle"}</option>
          <option value="home">{settings.locale === "fa" ? "مسکن" : "Home"}</option>
          <option value="education">{settings.locale === "fa" ? "آموزش" : "Education"}</option>
          <option value="investment">{settings.locale === "fa" ? "سرمایه‌گذاری" : "Investment"}</option>
          <option value="custom">{settings.locale === "fa" ? "سفارشی" : "Custom"}</option>
        </FieldSelect>
        <TransactionDateField id="goal-target" label={words.targetDate} value={targetDate} locale={settings.locale} onChange={setTargetDate} />
        <FieldSelect value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">{words.linkedAccount}</option>
          {accounts.filter((account) => !account.archived).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </FieldSelect>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <button className={primaryButton} type="submit">{editing ? words.save : words.createGoal}</button>
      </form>
      {goals.map((goal) => {
        const progress = goalProgress(goal, contributions);
        const history = contributions.filter((row) => row.goalId === goal.id).sort((a, b) => b.at - a.at);
        return (
          <article key={goal.id} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-bold">{goal.name}</h2>
            <p className="text-sm text-muted"><Money value={progress.saved} /> / <Money value={goal.targetAmount} /> · {words.remaining}: <Money value={progress.remaining} /></p>
            <div className="my-3 h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-success" style={{ width: `${Math.min(100, progress.ratio * 100)}%` }} /></div>
            {goal.targetDate && <p className="text-xs text-muted">{words.targetDate}: {formatDateInput(goal.targetDate, settings.locale)}</p>}
            {progress.requiredMonthly !== null && <p className="text-xs text-muted">{words.monthlyNeed}: <Money value={progress.requiredMonthly} /></p>}
            {progress.requiredWeekly !== null && <p className="text-xs text-muted">{words.weeklyNeed}: <Money value={progress.requiredWeekly} /></p>}
            {progress.estimatedCompletion && <p className="text-xs text-muted">{words.estimatedDone}: {formatDateInput(progress.estimatedCompletion, settings.locale)}</p>}
            {progress.overdue && <p className="text-xs font-semibold text-warning">{words.remainingTime}</p>}
            {goal.accountId && <p className="mt-1 text-xs text-muted">{words.linkedAccount}: {accounts.find((account) => account.id === goal.accountId)?.name}. {words.allocateHint}</p>}
            {goal.status === "active" && (
              <>
                <input className={`${inputClass} mt-3`} value={amount[goal.id] ?? ""} onChange={(event) => setAmount((current) => ({ ...current, [goal.id]: event.target.value }))} placeholder={words.amount} />
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" className={primaryButton} onClick={() => void move(goal, "add")}>{words.contribute}</button>
                  <button type="button" className={secondaryButton} onClick={() => void move(goal, "withdraw")}>{words.withdraw}</button>
                </div>
              </>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => {
                setEditing(goal.id);
                setName(goal.name);
                setTarget(String(goal.targetAmount));
                setStarting(goal.startingAmount ? String(goal.startingAmount) : "");
                setKind(goal.kind);
                setTargetDate(goal.targetDate ? formatDateInput(goal.targetDate, settings.locale) : "");
                setAccountId(goal.accountId ?? "");
              }}>{words.edit}</button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => void saveGoal({ ...goal, status: goal.status === "paused" ? "active" : "paused", updatedAt: stampNow() })}>
                {goal.status === "paused" ? words.resume : words.pause}
              </button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => void saveGoal({ ...goal, status: "completed", updatedAt: stampNow() })}>{words.complete}</button>
              <button type="button" className={`${secondaryButton} h-11 text-sm`} onClick={() => void saveGoal({ ...goal, status: goal.status === "archived" ? "active" : "archived", updatedAt: stampNow() })}>
                {goal.status === "archived" ? words.restore : words.archive}
              </button>
            </div>
            {history.length > 0 && (
              <div className="mt-3">
                <p className="text-xs font-semibold text-muted">{words.contributionHistory}</p>
                {history.slice(0, 5).map((row) => (
                  <p key={row.id} className="text-xs text-muted"><Money value={row.amount} currency={row.currency} /></p>
                ))}
              </div>
            )}
          </article>
        );
      })}
      {!goals.length && <p className="text-sm text-muted">{words.emptyGoals}</p>}
    </div>
  );
}
