import { moneyToMinor, minorToMoney } from "./finance";
import type { GoalContribution, SavingsGoal } from "./types";

const zero = BigInt(0);

export type GoalProgress = {
  goal: SavingsGoal;
  savedMinor: bigint;
  saved: number;
  remainingMinor: bigint;
  remaining: number;
  ratio: number;
  overdue: boolean;
  requiredMonthly: number | null;
  requiredWeekly: number | null;
  estimatedCompletion: string | null;
};

export function goalSavedMinor(goal: SavingsGoal, contributions: readonly GoalContribution[]): bigint {
  const start = BigInt(goal.startingAmountMinor ?? moneyToMinor(goal.startingAmount, goal.currency) ?? 0);
  return contributions
    .filter((row) => row.goalId === goal.id)
    .reduce((sum, row) => sum + BigInt(row.amountMinor ?? moneyToMinor(row.amount, row.currency) ?? 0), start);
}

export function goalProgress(goal: SavingsGoal, contributions: readonly GoalContribution[], today = new Date()): GoalProgress {
  const savedMinor = goalSavedMinor(goal, contributions);
  const target = BigInt(goal.targetAmountMinor ?? moneyToMinor(goal.targetAmount, goal.currency) ?? 0);
  const remainingMinor = target > savedMinor ? target - savedMinor : zero;
  const ratio = target === zero ? 0 : Number(savedMinor) / Number(target);
  const overdue = Boolean(goal.targetDate && goal.status === "active" && goal.targetDate < today.toISOString().slice(0, 10) && remainingMinor > zero);
  let requiredMonthly: number | null = null;
  let requiredWeekly: number | null = null;
  if (goal.targetDate && remainingMinor > zero) {
    const end = new Date(`${goal.targetDate}T12:00:00`);
    const days = Math.max(1, Math.ceil((end.getTime() - today.getTime()) / 86_400_000));
    requiredMonthly = minorToMoney((remainingMinor * BigInt(30)) / BigInt(days), goal.currency);
    requiredWeekly = minorToMoney((remainingMinor * BigInt(7)) / BigInt(days), goal.currency);
  }
  const recent = contributions.filter((row) => row.goalId === goal.id).sort((a, b) => a.at - b.at);
  let estimatedCompletion: string | null = null;
  if (recent.length >= 2 && remainingMinor > zero) {
    const span = Math.max(1, recent[recent.length - 1].at - recent[0].at);
    const gained = recent.reduce((sum, row) => sum + BigInt(row.amountMinor ?? 0), zero);
    if (gained > zero) {
      const ms = Number((remainingMinor * BigInt(span)) / gained);
      estimatedCompletion = new Date(today.getTime() + ms).toISOString().slice(0, 10);
    }
  }
  return {
    goal,
    savedMinor,
    saved: minorToMoney(savedMinor, goal.currency),
    remainingMinor,
    remaining: minorToMoney(remainingMinor, goal.currency),
    ratio,
    overdue,
    requiredMonthly,
    requiredWeekly,
    estimatedCompletion,
  };
}

export function contributionDelta(amount: number, direction: "add" | "withdraw"): number {
  return direction === "withdraw" ? -Math.abs(amount) : Math.abs(amount);
}
