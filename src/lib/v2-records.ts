import { isKnownCategory } from "./categories";
import { minorToMoney, moneyToMinor } from "./finance";
import { asObject, isCurrency, RecordError } from "./records";
import type { CustomCategory } from "./types";
import type {
  AssetLot, Budget, CategoryRule, Commitment, DebtRecord, GoalEvent, RecurringRule, SavingGoal, ScheduledPayment, ValuationSnapshot,
} from "./v2-types";

function text(input: unknown, limit: number, required = false): string {
  if (typeof input !== "string" || input.length > limit || (required && !input.trim())) throw new RecordError("invalid");
  return input;
}

function optionalText(input: unknown, limit: number): string | undefined {
  return input === undefined ? undefined : text(input, limit);
}

function timestamp(input: unknown): number {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || !Number.isFinite(new Date(input).getTime())) {
    throw new RecordError("invalid");
  }
  return input;
}

function money(amount: unknown, currency: unknown, minor: unknown): { amount: number; amountMinor: number; currency: import("./types").Currency } {
  if (!isCurrency(currency)) throw new RecordError("invalid");
  const parsed = typeof amount === "number" ? moneyToMinor(amount, currency) : null;
  if (parsed === null || parsed < 0 || (minor !== undefined && minor !== parsed)) throw new RecordError("invalid");
  return { amount: minorToMoney(parsed, currency), amountMinor: parsed, currency };
}

export function validateBudget(input: unknown): Budget {
  const raw = asObject(input);
  const period = raw.period;
  if (period !== "month" && period !== "week") throw new RecordError("invalid");
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  const threshold = raw.alertThreshold ?? 80;
  if (typeof threshold !== "number" || threshold < 1 || threshold > 100) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    period,
    start: text(raw.start, 16, true),
    ...amounts,
    category: optionalText(raw.category, 256),
    alertThreshold: threshold,
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateGoal(input: unknown): SavingGoal {
  const raw = asObject(input);
  const target = money(raw.targetAmount, raw.currency, raw.targetAmountMinor);
  const allocatedMinor = typeof raw.allocatedAmount === "number" ? moneyToMinor(raw.allocatedAmount, target.currency) : null;
  if (allocatedMinor === null || allocatedMinor < 0) throw new RecordError("invalid");
  const status = raw.status ?? "active";
  if (status !== "active" && status !== "completed" && status !== "archived") throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    title: text(raw.title, 256, true),
    targetAmount: target.amount,
    targetAmountMinor: target.amountMinor,
    currency: target.currency,
    allocatedAmount: minorToMoney(allocatedMinor, target.currency),
    allocatedAmountMinor: allocatedMinor,
    targetDate: raw.targetDate === undefined ? undefined : timestamp(raw.targetDate),
    note: optionalText(raw.note, 16384),
    status,
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateGoalEvent(input: unknown): GoalEvent {
  const raw = asObject(input);
  if (raw.kind !== "allocate" && raw.kind !== "withdraw") throw new RecordError("invalid");
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  if (amounts.amountMinor <= 0) throw new RecordError("invalid");
  return {
    id: text(raw.id, 256, true),
    goalId: text(raw.goalId, 256, true),
    kind: raw.kind,
    ...amounts,
    at: timestamp(raw.at),
    note: optionalText(raw.note, 16384),
  };
}

export function validateRecurringRule(input: unknown): RecurringRule {
  const raw = asObject(input);
  const kinds = ["income", "expense", "installment", "bill", "rent", "subscription"];
  const intervals = ["weekly", "monthly", "yearly"];
  const statuses = ["active", "paused", "cancelled"];
  if (!kinds.includes(String(raw.kind)) || !intervals.includes(String(raw.interval)) || !statuses.includes(String(raw.status))) {
    throw new RecordError("invalid");
  }
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  return {
    id: text(raw.id, 256, true),
    title: text(raw.title, 256, true),
    kind: raw.kind as RecurringRule["kind"],
    ...amounts,
    category: text(raw.category, 256, true),
    interval: raw.interval as RecurringRule["interval"],
    nextDue: timestamp(raw.nextDue),
    status: raw.status as RecurringRule["status"],
    note: optionalText(raw.note, 16384),
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateScheduledPayment(input: unknown): ScheduledPayment {
  const raw = asObject(input);
  if (raw.status !== "upcoming" && raw.status !== "paid" && raw.status !== "skipped") throw new RecordError("invalid");
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  return {
    id: text(raw.id, 256, true),
    ruleId: text(raw.ruleId, 256, true),
    dueAt: timestamp(raw.dueAt),
    ...amounts,
    status: raw.status,
    transactionId: optionalText(raw.transactionId, 256),
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateDebt(input: unknown): DebtRecord {
  const raw = asObject(input);
  if (raw.kind !== "debt" && raw.kind !== "receivable") throw new RecordError("invalid");
  if (raw.status !== "open" && raw.status !== "settled") throw new RecordError("invalid");
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  return {
    id: text(raw.id, 256, true),
    title: text(raw.title, 256, true),
    kind: raw.kind,
    ...amounts,
    counterparty: text(raw.counterparty, 256, true),
    dueAt: raw.dueAt === undefined ? undefined : timestamp(raw.dueAt),
    status: raw.status,
    note: optionalText(raw.note, 16384),
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateAssetLot(input: unknown): AssetLot {
  const raw = asObject(input);
  if (raw.kind !== "purchase" && raw.kind !== "sale") throw new RecordError("invalid");
  if (!isCurrency(raw.currency)) throw new RecordError("invalid");
  if (typeof raw.quantity !== "number" || !Number.isFinite(raw.quantity) || raw.quantity <= 0) throw new RecordError("invalid");
  if (typeof raw.unitPrice !== "number" || !Number.isFinite(raw.unitPrice) || raw.unitPrice <= 0) throw new RecordError("invalid");
  const fee = money(raw.fee ?? 0, raw.currency, raw.feeMinor);
  return {
    id: text(raw.id, 256, true),
    holdingId: text(raw.holdingId, 256, true),
    kind: raw.kind,
    quantity: raw.quantity,
    unitPrice: raw.unitPrice,
    fee: fee.amount,
    feeMinor: fee.amountMinor,
    currency: raw.currency,
    at: timestamp(raw.at),
    note: optionalText(raw.note, 16384),
  };
}

export function validateValuation(input: unknown): ValuationSnapshot {
  const raw = asObject(input);
  if (!isCurrency(raw.currency) || (raw.source !== "market" && raw.source !== "manual")) throw new RecordError("invalid");
  if (typeof raw.valueMinor !== "number" || !Number.isSafeInteger(raw.valueMinor) || raw.valueMinor < 0) throw new RecordError("invalid");
  return { id: text(raw.id, 256, true), at: timestamp(raw.at), currency: raw.currency, valueMinor: raw.valueMinor, source: raw.source };
}

const COMMITMENT_TYPES = ["cheque", "rent", "installment", "bill", "subscription", "debt", "custom", "other"] as const;
const COMMITMENT_STATUSES = ["pending", "paid", "received", "returned", "cancelled"] as const;
const COMMITMENT_INTERVALS = ["once", "weekly", "monthly", "yearly"] as const;
const REMINDER_DAYS = new Set([0, 1, 3, 7]);

export function validateCommitment(input: unknown): Commitment {
  const raw = asObject(input);
  if (!COMMITMENT_TYPES.includes(raw.type as Commitment["type"])) throw new RecordError("invalid");
  if (!COMMITMENT_STATUSES.includes(raw.status as Commitment["status"])) throw new RecordError("invalid");
  const interval = raw.interval ?? "once";
  if (!COMMITMENT_INTERVALS.includes(interval as Commitment["interval"])) throw new RecordError("invalid");
  const amounts = money(raw.amount, raw.currency, raw.amountMinor);
  if (amounts.amountMinor <= 0) throw new RecordError("invalid");
  const reminderDays = Array.isArray(raw.reminderDays) ? raw.reminderDays : [7, 3, 1, 0];
  if (!reminderDays.every((day) => typeof day === "number" && REMINDER_DAYS.has(day))) throw new RecordError("invalid");
  const type = raw.type as Commitment["type"];
  const chequeDirection = raw.chequeDirection;
  if (type === "cheque") {
    if (chequeDirection !== "incoming" && chequeDirection !== "outgoing") throw new RecordError("invalid");
  } else if (chequeDirection !== undefined) {
    throw new RecordError("invalid");
  }
  return {
    id: text(raw.id, 256, true),
    title: text(raw.title, 256, true),
    type,
    ...amounts,
    dueAt: timestamp(raw.dueAt),
    accountId: optionalText(raw.accountId, 256),
    counterparty: optionalText(raw.counterparty, 256),
    bank: optionalText(raw.bank, 256),
    chequeNumber: optionalText(raw.chequeNumber, 64),
    chequeDirection: type === "cheque" ? chequeDirection as Commitment["chequeDirection"] : undefined,
    interval: interval as Commitment["interval"],
    reminderDays: [...new Set(reminderDays as number[])].sort((a, b) => b - a),
    note: optionalText(raw.note, 16384),
    status: raw.status as Commitment["status"],
    transactionId: optionalText(raw.transactionId, 256),
    lastSettledDueAt: raw.lastSettledDueAt === undefined ? undefined : timestamp(raw.lastSettledDueAt),
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}

export function validateCategoryRule(input: unknown, customs: CustomCategory[] = []): CategoryRule {
  const raw = asObject(input);
  if (raw.match !== "title" && raw.match !== "merchant" && raw.match !== "bank-title") throw new RecordError("invalid");
  const category = text(raw.category, 256, true);
  if (customs.length && !isKnownCategory(category, customs)) throw new RecordError("relationship");
  return {
    id: text(raw.id, 256, true),
    match: raw.match,
    pattern: text(raw.pattern, 256, true),
    bank: optionalText(raw.bank, 256),
    category,
    createdAt: timestamp(raw.createdAt),
    updatedAt: timestamp(raw.updatedAt),
  };
}
