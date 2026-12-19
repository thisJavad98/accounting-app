export type Locale = "fa" | "en";
export type Currency = "IRT" | "IRR" | "USD" | "EUR";
/** `transfer` moves money between the user's own accounts and never counts as spending or income. */
export type TxKind = "expense" | "income" | "transfer";
export type TransactionSource = "manual" | "sms" | "legacy";
export type AccountType = "bank" | "cash" | "digital" | "other";

export type Account = {
  id: string;
  name: string;
  bank: string;
  currency: Currency;
  identifier?: string;
  type?: AccountType;
  maskedCard?: string;
  maskedAccount?: string;
  /** Known opening balance in `currency`. `null` means unknown and needs reconciliation. */
  openingBalance?: number | null;
  openingBalanceMinor?: number | null;
  icon?: string;
  color?: string;
  createdAt?: number;
  updatedAt?: number;
  archived?: boolean;
  notes?: string;
};

export type BuiltinCategoryId =
  | "food"
  | "grocery"
  | "transport"
  | "shopping"
  | "bills"
  | "health"
  | "fun"
  | "home"
  | "transfer"
  | "salary"
  | "other";

/** Built-in id, or a user-created id like `c_…`. */
export type CategoryId = BuiltinCategoryId | (string & {});

export type CustomCategory = {
  id: CategoryId;
  name: string;
};

export type TransactionSplit = {
  category: CategoryId;
  amount: number;
  amountMinor?: number;
  note?: string;
};

export type Transaction = {
  id: string;
  kind: TxKind;
  amount: number;
  /** Original currency and integer minor units. Legacy import fills these in once. */
  originalCurrency?: Currency;
  amountMinor?: number;
  /** epoch milliseconds */
  at: number;
  title: string;
  note: string;
  category: CategoryId;
  bank: string;
  /** Account balance reported by the bank SMS, if any. */
  balance: number | null;
  balanceCurrency?: Currency;
  balanceMinor?: number;
  accountId?: string;
  source?: TransactionSource;
  createdAt?: number;
  updatedAt?: number;
  importedAt?: number;
  smsFingerprint?: string;
  smsAccountSuffix?: string;
  smsAt?: number;
  smsBalanceOnly?: boolean;
  /** Marked by the user in the month-end report as an unnecessary buy to cut/save. */
  unnecessary?: boolean;
  /** Transfers only: the account the money left. */
  fromAccount?: string;
  /** Transfers only: the account the money arrived in. */
  toAccount?: string;
  tags?: string[];
  splits?: TransactionSplit[];
  /** Shared by a transfer and its optional fee expense. */
  transferId?: string;
  transferFee?: boolean;
  reference?: string;
};

export type Theme = "system" | "light" | "dark";

export type Settings = {
  locale: Locale;
  currency: Currency;
  theme: Theme;
  /** Categories the user keeps featured first in pickers. */
  favoriteCategories: CategoryId[];
  /** User-created categories, stored with their display names. */
  customCategories: CustomCategory[];
  hideAmounts?: boolean;
  budgetAlerts?: boolean;
  browserNotifications?: boolean;
};

export type BudgetPeriod = "monthly" | "weekly";

export type Budget = {
  id: string;
  name: string;
  amount: number;
  amountMinor?: number;
  currency: Currency;
  period: BudgetPeriod;
  start: string;
  end?: string;
  category?: CategoryId;
  accountId?: string;
  recurring: boolean;
  thresholds: number[];
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type GoalKind = "emergency" | "travel" | "vehicle" | "home" | "education" | "investment" | "custom";
export type GoalStatus = "active" | "paused" | "completed" | "archived";

export type SavingsGoal = {
  id: string;
  name: string;
  kind: GoalKind;
  targetAmount: number;
  targetAmountMinor?: number;
  startingAmount: number;
  startingAmountMinor?: number;
  currency: Currency;
  targetDate?: string;
  accountId?: string;
  icon?: string;
  color?: string;
  notes?: string;
  status: GoalStatus;
  createdAt: number;
  updatedAt: number;
};

export type GoalContribution = {
  id: string;
  goalId: string;
  amount: number;
  amountMinor?: number;
  currency: Currency;
  at: number;
  note?: string;
  /** `allocate` earmarks existing funds. `transfer` records a move into a linked account. */
  mode: "allocate" | "transfer";
  transferTxId?: string;
  createdAt: number;
};

export type Tag = {
  id: string;
  name: string;
  color?: string;
  createdAt: number;
  updatedAt: number;
};

export type BalanceAdjustment = {
  id: string;
  accountId: string;
  amount: number;
  amountMinor?: number;
  currency: Currency;
  at: number;
  note: string;
  createdAt: number;
  updatedAt: number;
};

export type CategoryMemory = {
  id: string;
  key: string;
  category: CategoryId;
  count: number;
  updatedAt: number;
};

export type AccountMapping = {
  id: string;
  suffix: string;
  bank: string;
  accountId: string;
  updatedAt: number;
};
