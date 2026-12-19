import { addInterval } from "./recurring";
import { dayKey, fromDayKey } from "./dates";
import type {
  Commitment, CommitmentInterval, DebtRecord, RecurringRule, ScheduledPayment,
} from "./v2-types";
import type { Currency } from "./types";

export type ObligationDirection = "in" | "out";

export type UpcomingObligation = {
  id: string;
  source: "commitment" | "scheduled" | "debt";
  sourceId: string;
  title: string;
  type: string;
  amountMinor: number;
  currency: Currency;
  dueAt: number;
  accountId?: string;
  direction: ObligationDirection;
  status: string;
  chequeNumber?: string;
};

const DAY = 24 * 60 * 60 * 1000;

export function nextCommitmentDue(dueAt: number, interval: CommitmentInterval): number {
  if (interval === "once") return dueAt;
  return addInterval(dueAt, interval);
}

export function isOpenCommitment(commitment: Commitment): boolean {
  return commitment.status === "pending";
}

function outgoingCommitment(commitment: Commitment): boolean {
  return commitment.type !== "cheque" || commitment.chequeDirection !== "incoming";
}

function commitmentObligation(commitment: Commitment, due: number, status: string): UpcomingObligation {
  return {
    id: `${commitment.id}:${due}`,
    source: "commitment",
    sourceId: commitment.id,
    title: commitment.title,
    type: commitment.type,
    amountMinor: commitment.amountMinor,
    currency: commitment.currency,
    dueAt: due,
    accountId: commitment.accountId,
    direction: outgoingCommitment(commitment) ? "out" : "in",
    status,
    chequeNumber: commitment.chequeNumber,
  };
}

function firstOpenDue(commitment: Commitment, now: number): number {
  let due = commitment.dueAt;
  let guard = 0;
  while (commitment.interval !== "once" && due < now - 45 * DAY && guard < 120) {
    due = nextCommitmentDue(due, commitment.interval);
    guard++;
  }
  return due;
}

export function expandCommitment(commitment: Commitment, horizonDays = 45, now = Date.now()): UpcomingObligation[] {
  if (!isOpenCommitment(commitment)) return [];
  const horizon = now + horizonDays * DAY;
  const items: UpcomingObligation[] = [];
  let due = firstOpenDue(commitment, now);
  let guard = 0;
  while (due <= horizon && guard < 24) {
    if (commitment.lastSettledDueAt !== due) {
      items.push(commitmentObligation(commitment, due, commitment.status));
    }
    if (commitment.interval === "once") break;
    due = nextCommitmentDue(due, commitment.interval);
    guard++;
  }
  return items;
}

export function collectCalendarObligations(input: {
  commitments: readonly Commitment[];
  scheduledPayments: readonly ScheduledPayment[];
  recurringRules: readonly RecurringRule[];
  debts: readonly DebtRecord[];
  days: readonly string[];
}): UpcomingObligation[] {
  if (!input.days.length) return [];
  const daySet = new Set(input.days);
  const start = fromDayKey(input.days[0]).getTime() - DAY;
  const end = fromDayKey(input.days[input.days.length - 1]).getTime() + DAY;
  const items: UpcomingObligation[] = [];

  for (const commitment of input.commitments) {
    if (commitment.status === "cancelled") continue;
    const seen = new Set<number>();
    const add = (due: number, status: string) => {
      if (seen.has(due) || !daySet.has(dayKey(new Date(due)))) return;
      seen.add(due);
      items.push(commitmentObligation(commitment, due, status));
    };
    if (commitment.lastSettledDueAt) {
      add(commitment.lastSettledDueAt, outgoingCommitment(commitment) ? "paid" : "received");
    }
    if (commitment.status !== "pending") {
      add(commitment.dueAt, commitment.status);
      continue;
    }
    let due = commitment.dueAt;
    let guard = 0;
    while (due < start && commitment.interval !== "once" && guard < 120) {
      due = nextCommitmentDue(due, commitment.interval);
      guard++;
    }
    guard = 0;
    while (due <= end && guard < 36) {
      if (commitment.lastSettledDueAt !== due) add(due, "pending");
      if (commitment.interval === "once") break;
      due = nextCommitmentDue(due, commitment.interval);
      guard++;
    }
  }

  const rules = new Map(input.recurringRules.map((rule) => [rule.id, rule]));
  for (const payment of input.scheduledPayments) {
    if (!daySet.has(dayKey(new Date(payment.dueAt)))) continue;
    const rule = rules.get(payment.ruleId);
    if (!rule) continue;
    items.push({
      id: payment.id,
      source: "scheduled",
      sourceId: payment.id,
      title: rule.title,
      type: rule.kind,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      dueAt: payment.dueAt,
      direction: rule.kind === "income" ? "in" : "out",
      status: payment.status,
    });
  }
  for (const debt of input.debts) {
    if (debt.dueAt === undefined || !daySet.has(dayKey(new Date(debt.dueAt)))) continue;
    items.push({
      id: debt.id,
      source: "debt",
      sourceId: debt.id,
      title: debt.title,
      type: debt.kind,
      amountMinor: debt.amountMinor,
      currency: debt.currency,
      dueAt: debt.dueAt,
      direction: debt.kind === "receivable" ? "in" : "out",
      status: debt.status,
    });
  }
  return items.sort((a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id));
}

export function collectObligations(input: {
  commitments: readonly Commitment[];
  scheduledPayments: readonly ScheduledPayment[];
  recurringRules: readonly RecurringRule[];
  debts: readonly DebtRecord[];
  horizonDays?: number;
  now?: number;
}): UpcomingObligation[] {
  const now = input.now ?? Date.now();
  const horizonDays = input.horizonDays ?? 45;
  const until = now + horizonDays * DAY;
  const items: UpcomingObligation[] = [];
  for (const commitment of input.commitments) {
    items.push(...expandCommitment(commitment, horizonDays, now));
  }
  const rules = new Map(input.recurringRules.map((rule) => [rule.id, rule]));
  for (const payment of input.scheduledPayments) {
    if (payment.status !== "upcoming" || payment.dueAt > until) continue;
    const rule = rules.get(payment.ruleId);
    if (!rule || rule.status !== "active") continue;
    items.push({
      id: payment.id,
      source: "scheduled",
      sourceId: payment.id,
      title: rule.title,
      type: rule.kind,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      dueAt: payment.dueAt,
      direction: rule.kind === "income" ? "in" : "out",
      status: payment.status,
    });
  }
  for (const debt of input.debts) {
    if (debt.status !== "open" || debt.dueAt === undefined || debt.dueAt > until) continue;
    items.push({
      id: debt.id,
      source: "debt",
      sourceId: debt.id,
      title: debt.title,
      type: debt.kind,
      amountMinor: debt.amountMinor,
      currency: debt.currency,
      dueAt: debt.dueAt,
      direction: debt.kind === "receivable" ? "in" : "out",
      status: debt.status,
    });
  }
  return items.sort((a, b) => a.dueAt - b.dueAt || a.id.localeCompare(b.id));
}

export function settleCommitment(
  commitment: Commitment,
  transactionId: string,
  now = Date.now(),
): Commitment {
  if (commitment.transactionId === transactionId) return commitment;
  if (commitment.interval !== "once") {
    return {
      ...commitment,
      dueAt: nextCommitmentDue(commitment.dueAt, commitment.interval),
      lastSettledDueAt: commitment.dueAt,
      transactionId,
      status: "pending",
      updatedAt: now,
    };
  }
  const incoming = commitment.type === "cheque" && commitment.chequeDirection === "incoming";
  return {
    ...commitment,
    status: incoming ? "received" : "paid",
    transactionId,
    lastSettledDueAt: commitment.dueAt,
    updatedAt: now,
  };
}

export function canSettle(commitment: Commitment, dueAt = commitment.dueAt): boolean {
  if (commitment.status !== "pending") return false;
  if (commitment.transactionId && commitment.lastSettledDueAt === dueAt && commitment.interval === "once") return false;
  if (commitment.lastSettledDueAt === dueAt) return false;
  return true;
}

export function obligationDay(dueAt: number): string {
  return dayKey(new Date(dueAt));
}

export const DEFAULT_REMINDER_DAYS = [7, 3, 1, 0];
