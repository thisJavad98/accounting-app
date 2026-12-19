"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useState } from "react";
import { parseDateInput } from "@/lib/date-input";
import { fromDayKey } from "@/lib/dates";
import { canCreateSavingGoal, canUsePlusFeature } from "@/lib/entitlements";
import { moneyToMinor } from "@/lib/finance";
import { newId, parseAmountInput, timestampNow } from "@/lib/format";
import { allocatableCashMinor, estimateGoalCompletion, goalProgress } from "@/lib/goals";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

export function GoalsView() {
  const { t, settings, holdings, goals, goalEvents, entitlement, saveGoal, saveGoalEvent } = useStore();
  const [title, setTitle] = useState("");
  const [targetText, setTargetText] = useState("");
  const [dateText, setDateText] = useState("");
  const [note, setNote] = useState("");
  const [allocText, setAllocText] = useState("");
  const active = goals.filter((goal) => goal.status === "active");
  const archived = goals.filter((goal) => goal.status !== "active");
  const available = allocatableCashMinor(holdings, goals, goalEvents);
  const plus = canUsePlusFeature("multipleGoals", entitlement);

  async function createGoal() {
    if (!canCreateSavingGoal(active.length, entitlement)) return;
    const target = parseAmountInput(targetText, settings.currency);
    const minor = target === null ? null : moneyToMinor(target, settings.currency);
    if (!title.trim() || target === null || minor === null || minor <= 0) return;
    const parsedDate = dateText.trim() ? parseDateInput(dateText, settings.locale) : null;
    const now = timestampNow();
    await saveGoal({
      id: newId(),
      title: title.trim(),
      targetAmount: target,
      targetAmountMinor: minor,
      currency: settings.currency,
      allocatedAmount: 0,
      allocatedAmountMinor: 0,
      targetDate: parsedDate ? fromDayKey(parsedDate).getTime() : undefined,
      note: note.trim() || undefined,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    setTitle("");
    setTargetText("");
    setDateText("");
    setNote("");
  }

  async function move(goalId: string, kind: "allocate" | "withdraw") {
    const amount = parseAmountInput(allocText, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (amount === null || minor === null || minor <= 0) return;
    const goal = goals.find((item) => item.id === goalId);
    if (!goal) return;
    if (kind === "allocate" && holdings.some((holding) => holding.kind === "cash") && BigInt(minor) > available) return;
    const progress = goalProgress(goal, goalEvents);
    if (kind === "withdraw" && BigInt(minor) > progress.allocatedMinor) return;
    const now = timestampNow();
    await saveGoalEvent({
      id: newId(), goalId, kind, amount, amountMinor: minor, currency: settings.currency, at: now,
    });
    const nextAllocated = kind === "withdraw" ? Math.max(0, goal.allocatedAmount - amount) : goal.allocatedAmount + amount;
    const nextMinor = kind === "withdraw" ? Math.max(0, goal.allocatedAmountMinor - minor) : goal.allocatedAmountMinor + minor;
    await saveGoal({
      ...goal,
      allocatedAmount: nextAllocated,
      allocatedAmountMinor: nextMinor,
      status: nextMinor >= goal.targetAmountMinor ? "completed" : goal.status,
      updatedAt: now,
    });
    setAllocText("");
  }

  async function archive(goalId: string) {
    const goal = goals.find((item) => item.id === goalId);
    if (!goal || !plus) return;
    await saveGoal({ ...goal, status: "archived", updatedAt: timestampNow() });
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-5">
      <AppLink href="/app/reports/savings" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.portfolio}
      </AppLink>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.v2.goals}</h1>
        <p className="text-sm leading-relaxed text-muted">{t.v2.goalsHint}</p>
      </header>

      {available > BigInt(0) && (
        <p className="text-sm text-muted">{t.v2.availableCash}: <Money value={available} currency={settings.currency} className="font-semibold text-ink" /></p>
      )}

      {active.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-7 text-sm text-muted">{t.v2.goalEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {active.map((goal) => {
            const progress = goalProgress(goal, goalEvents);
            const eta = plus ? estimateGoalCompletion(goal, goalEvents) : null;
            const events = goalEvents.filter((event) => event.goalId === goal.id).sort((a, b) => b.at - a.at);
            return (
              <li key={goal.id} className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-bold">{goal.title}</h2>
                  <span className="text-sm text-muted">{Math.round(progress.percent)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${progress.percent}%` }} />
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted">{t.v2.allocated}</span>
                  <Money value={progress.allocatedMinor} currency={goal.currency} className="font-semibold" />
                </div>
                {goal.note && <p className="text-sm text-muted">{goal.note}</p>}
                {eta && <p className="text-xs text-muted">{t.v2.estimate}</p>}
                <input className={inputClass} inputMode="decimal" value={allocText} onChange={(event) => setAllocText(event.target.value)} aria-label={t.v2.allocated} />
                <button type="button" className={secondaryButton} onClick={() => void move(goal.id, "allocate")}>{t.v2.allocated}</button>
                <button type="button" className={secondaryButton} onClick={() => void move(goal.id, "withdraw")}>{t.v2.withdraw}</button>
                {plus && events.length > 0 && (
                  <ul className="flex flex-col gap-1 text-xs text-muted">
                    <li className="font-semibold text-ink">{t.v2.history}</li>
                    {events.map((event) => (
                      <li key={event.id}>{event.kind === "withdraw" ? t.v2.withdraw : t.v2.allocated}</li>
                    ))}
                  </ul>
                )}
                {plus && progress.percent >= 100 && (
                  <button type="button" className={secondaryButton} onClick={() => void archive(goal.id)}>{t.v2.archive}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">{t.v2.archive}</h2>
          {archived.map((goal) => (
            <p key={goal.id} className="rounded-2xl bg-sunken p-4 text-sm">{goal.title}</p>
          ))}
        </section>
      )}

      {canCreateSavingGoal(active.length, entitlement) ? (
        <section className="flex flex-col gap-3">
          <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.v2.goals} />
          <input className={inputClass} inputMode="decimal" value={targetText} onChange={(event) => setTargetText(event.target.value)} placeholder={t.v2.target} />
          <input className={inputClass} value={dateText} onChange={(event) => setDateText(event.target.value)} placeholder={t.v2.targetDate} />
          <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.v2.note} />
          <button type="button" className={primaryButton} onClick={() => void createGoal()}>{t.v2.addGoal}</button>
        </section>
      ) : (
        <PlusGate feature="multipleGoals">
          <p className="text-sm text-muted">{t.v2.plusNeeded}</p>
        </PlusGate>
      )}
    </div>
  );
}
