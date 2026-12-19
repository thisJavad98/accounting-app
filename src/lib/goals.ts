import type { GoalEvent, SavingGoal } from "./v2-types";
import type { PortfolioHolding } from "./portfolio";

export type GoalProgress = {
  goal: SavingGoal;
  allocatedMinor: bigint;
  targetMinor: bigint;
  percent: number;
  remainingMinor: bigint;
};

export function goalAllocatedMinor(goal: SavingGoal, events: readonly GoalEvent[]): bigint {
  const related = events.filter((event) => event.goalId === goal.id);
  if (!related.length) return BigInt(goal.allocatedAmountMinor);
  return related.reduce((total, event) => {
    const amount = BigInt(event.amountMinor);
    return event.kind === "withdraw" ? total - amount : total + amount;
  }, BigInt(0));
}

export function goalProgress(goal: SavingGoal, events: readonly GoalEvent[] = []): GoalProgress {
  const allocated = goalAllocatedMinor(goal, events);
  const target = BigInt(goal.targetAmountMinor);
  const percent = target > BigInt(0) ? Math.min(100, Number((allocated * BigInt(1000)) / target) / 10) : 0;
  return {
    goal,
    allocatedMinor: allocated < BigInt(0) ? BigInt(0) : allocated,
    targetMinor: target,
    percent,
    remainingMinor: target > allocated ? target - allocated : BigInt(0),
  };
}

/** Cash savings available to assign. Goal allocations never create new holdings. */
export function allocatableCashMinor(holdings: readonly PortfolioHolding[], goals: readonly SavingGoal[], events: readonly GoalEvent[]): bigint {
  const cash = holdings
    .filter((holding) => holding.kind === "cash")
    .reduce((total, holding) => total + BigInt(holding.costBasisMinor ?? 0), BigInt(0));
  const allocated = goals
    .filter((goal) => goal.status === "active")
    .reduce((total, goal) => total + goalAllocatedMinor(goal, events), BigInt(0));
  return cash > allocated ? cash - allocated : BigInt(0);
}

export function estimateGoalCompletion(goal: SavingGoal, events: readonly GoalEvent[], now = Date.now()): number | null {
  const progress = goalProgress(goal, events);
  if (progress.remainingMinor <= BigInt(0)) return now;
  const contributions = events
    .filter((event) => event.goalId === goal.id && event.kind === "allocate")
    .sort((a, b) => a.at - b.at);
  if (contributions.length < 2) return null;
  const span = contributions[contributions.length - 1].at - contributions[0].at;
  if (span <= 0) return null;
  const total = contributions.reduce((sum, event) => sum + BigInt(event.amountMinor), BigInt(0));
  const perMs = Number(total) / span;
  if (perMs <= 0) return null;
  return now + Number(progress.remainingMinor) / perMs;
}

export function savingsDoubleCountGuard(portfolioCashMinor: bigint, goalAllocatedMinorTotal: bigint): {
  portfolioCashMinor: bigint;
  goalAllocatedMinor: bigint;
  combinedDisplayMinor: bigint;
} {
  return {
    portfolioCashMinor,
    goalAllocatedMinor: goalAllocatedMinorTotal,
    combinedDisplayMinor: portfolioCashMinor,
  };
}
