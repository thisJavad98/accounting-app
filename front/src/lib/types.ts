export type Locale = "fa" | "en";
export type Currency = "IRT" | "IRR" | "USD" | "EUR";
/** `transfer` moves money between the user's own accounts and never counts as spending or income. */
export type TxKind = "expense" | "income" | "transfer";
export type SmsImportMethod = "paste" | "clipboard" | "shortcut" | "legacy-link";
export type TransactionSource = "manual" | "sms" | "receipt" | "voice" | "legacy";

export type Account = {
  id: string;
  name: string;
  bank: string;
  currency: Currency;
  identifier?: string;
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
  smsImportMethod?: SmsImportMethod;
  smsReferenceFingerprint?: string;
  smsTrackingFingerprint?: string;
  smsIdentifierFingerprint?: string;
  smsAccountSuffix?: string;
  smsAt?: number;
  smsBalanceOnly?: boolean;
  receiptFingerprint?: string;
  receiptTrackingFingerprint?: string;
  receiptAccountSuffix?: string;
  /** Marked by the user in the month-end report as an unnecessary buy to cut/save. */
  unnecessary?: boolean;
  excludeFromSpendingPlan?: boolean;
  /** Transfers only: the account the money left. */
  fromAccount?: string;
  /** Transfers only: the account the money arrived in. */
  toAccount?: string;
};

export type Theme = "system" | "light" | "dark";

export type AssistantCat = "katayoun" | "eskandar";

export type SpendingPlan = {
  enabled: boolean;
  start: string;
  calendar: Locale;
  currency: Exclude<Currency, "EUR">;
  limitMinor: number;
  level: "gentle" | "steady" | "strict";
  assistant: boolean;
  cat: AssistantCat;
  sound: boolean;
};

export type Settings = {
  spendingPlan?: SpendingPlan;
  locale: Locale;
  currency: Currency;
  theme: Theme;
  /** Categories the user keeps featured first in pickers. */
  favoriteCategories: CategoryId[];
  /** User-created categories, stored with their display names. */
  customCategories: CustomCategory[];
};
