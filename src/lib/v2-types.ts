import type { CategoryId, Currency } from "./types";

export type BudgetPeriod = "month" | "week";

export type Budget = {
  id: string;
  period: BudgetPeriod;
  /** Locale calendar month start, or week start, as a Gregorian day key. */
  start: string;
  amount: number;
  amountMinor: number;
  currency: Currency;
  /** Absent for the overall spending budget. */
  category?: CategoryId;
  alertThreshold: number;
  createdAt: number;
  updatedAt: number;
};

export type GoalStatus = "active" | "completed" | "archived";

export type SavingGoal = {
  id: string;
  title: string;
  targetAmount: number;
  targetAmountMinor: number;
  currency: Currency;
  allocatedAmount: number;
  allocatedAmountMinor: number;
  targetDate?: number;
  note?: string;
  status: GoalStatus;
  createdAt: number;
  updatedAt: number;
};

export type GoalEventKind = "allocate" | "withdraw";

export type GoalEvent = {
  id: string;
  goalId: string;
  kind: GoalEventKind;
  amount: number;
  amountMinor: number;
  currency: Currency;
  at: number;
  note?: string;
};

export type RecurringKind = "income" | "expense" | "installment" | "bill" | "rent" | "subscription";
export type RecurringInterval = "weekly" | "monthly" | "yearly";
export type RecurringStatus = "active" | "paused" | "cancelled";

export type RecurringRule = {
  id: string;
  title: string;
  kind: RecurringKind;
  amount: number;
  amountMinor: number;
  currency: Currency;
  category: CategoryId;
  interval: RecurringInterval;
  nextDue: number;
  status: RecurringStatus;
  note?: string;
  createdAt: number;
  updatedAt: number;
};

export type ScheduledStatus = "upcoming" | "paid" | "skipped";

export type ScheduledPayment = {
  id: string;
  ruleId: string;
  dueAt: number;
  amount: number;
  amountMinor: number;
  currency: Currency;
  status: ScheduledStatus;
  transactionId?: string;
  createdAt: number;
  updatedAt: number;
};

export type DebtKind = "debt" | "receivable";
export type DebtStatus = "open" | "settled";

export type DebtRecord = {
  id: string;
  title: string;
  kind: DebtKind;
  amount: number;
  amountMinor: number;
  currency: Currency;
  counterparty: string;
  dueAt?: number;
  status: DebtStatus;
  note?: string;
  createdAt: number;
  updatedAt: number;
};

export type AssetLotKind = "purchase" | "sale";

export type AssetLot = {
  id: string;
  holdingId: string;
  kind: AssetLotKind;
  quantity: number;
  unitPrice: number;
  fee: number;
  feeMinor: number;
  currency: Currency;
  at: number;
  note?: string;
};

export type ValuationSnapshot = {
  id: string;
  at: number;
  currency: Currency;
  valueMinor: number;
  source: "market" | "manual";
};

export type CommitmentType =
  | "cheque"
  | "rent"
  | "installment"
  | "bill"
  | "subscription"
  | "debt"
  | "custom"
  | "other";

export type CommitmentStatus = "pending" | "paid" | "received" | "returned" | "cancelled";
export type ChequeDirection = "incoming" | "outgoing";
export type CommitmentInterval = "once" | "weekly" | "monthly" | "yearly";

export type Commitment = {
  id: string;
  title: string;
  type: CommitmentType;
  amount: number;
  amountMinor: number;
  currency: Currency;
  dueAt: number;
  accountId?: string;
  counterparty?: string;
  bank?: string;
  chequeNumber?: string;
  chequeDirection?: ChequeDirection;
  interval: CommitmentInterval;
  reminderDays: number[];
  note?: string;
  status: CommitmentStatus;
  transactionId?: string;
  lastSettledDueAt?: number;
  createdAt: number;
  updatedAt: number;
};

export type CategoryRuleMatch = "title" | "merchant" | "bank-title";

export type CategoryRule = {
  id: string;
  match: CategoryRuleMatch;
  pattern: string;
  bank?: string;
  category: CategoryId;
  createdAt: number;
  updatedAt: number;
};

export type V2Collections = {
  budgets: Budget[];
  goals: SavingGoal[];
  goalEvents: GoalEvent[];
  recurringRules: RecurringRule[];
  scheduledPayments: ScheduledPayment[];
  debts: DebtRecord[];
  assetLots: AssetLot[];
  valuations: ValuationSnapshot[];
  categoryRules: CategoryRule[];
  commitments: Commitment[];
};

export const EMPTY_V2: V2Collections = {
  budgets: [],
  goals: [],
  goalEvents: [],
  recurringRules: [],
  scheduledPayments: [],
  debts: [],
  assetLots: [],
  valuations: [],
  categoryRules: [],
  commitments: [],
};
