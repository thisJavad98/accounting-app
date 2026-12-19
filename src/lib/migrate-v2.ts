import { moneyToMinor } from "./finance";
import { LEGACY_ACCOUNT_ID } from "./ledger";
import { DEFAULT_TAGS } from "./tags";
import type {
  Account, AccountMapping, BalanceAdjustment, Budget, CategoryMemory, GoalContribution,
  SavingsGoal, Settings, Tag, Transaction,
} from "./types";
import type { PortfolioHolding } from "./portfolio";

export const SCHEMA_MIGRATION_KEY = "schema-v2";

export type SchemaMigrationReport = {
  version: 2;
  completedAt: number;
  defaultAccountId: string | null;
  assignedTransactions: number;
  upgradedAccounts: number;
};

export type PlannerData = {
  transactions: Transaction[];
  accounts: Account[];
  holdings: PortfolioHolding[];
  settings: Settings;
  budgets: Budget[];
  goals: SavingsGoal[];
  contributions: GoalContribution[];
  tags: Tag[];
  adjustments: BalanceAdjustment[];
  categoryMemory: CategoryMemory[];
  accountMappings: AccountMapping[];
};

export function upgradeAccount(account: Account, now = Date.now()): Account {
  return {
    ...account,
    type: account.type ?? (account.bank ? "bank" : "other"),
    openingBalance: account.openingBalance === undefined ? null : account.openingBalance,
    openingBalanceMinor: account.openingBalanceMinor === undefined
      ? (account.openingBalance == null ? null : moneyToMinor(account.openingBalance, account.currency))
      : account.openingBalanceMinor,
    icon: account.icon ?? (account.type === "cash" ? "wallet" : "bank"),
    color: account.color ?? "#c8440f",
    createdAt: account.createdAt ?? now,
    updatedAt: account.updatedAt ?? now,
    archived: account.archived === true,
    notes: account.notes ?? "",
  };
}

function resolveEndpoint(value: string | undefined, accounts: Account[]): string | undefined {
  if (!value) return undefined;
  if (accounts.some((account) => account.id === value)) return value;
  const matches = accounts.filter((account) => account.name === value);
  return matches.length === 1 ? matches[0].id : value;
}

export function migratePlannerData(input: Partial<PlannerData> & Pick<PlannerData, "transactions" | "accounts" | "holdings" | "settings">, now = Date.now()): {
  data: PlannerData;
  report: SchemaMigrationReport;
} {
  const accounts = input.accounts.map((account) => upgradeAccount(account, now));
  let assigned = 0;
  let defaultAccountId: string | null = accounts.find((account) => account.id === LEGACY_ACCOUNT_ID)?.id ?? null;
  const needsDefault = input.transactions.some((tx) => !tx.smsBalanceOnly && tx.kind !== "transfer" && !tx.accountId);
  if (needsDefault && !defaultAccountId) {
    defaultAccountId = LEGACY_ACCOUNT_ID;
    accounts.push(upgradeAccount({
      id: LEGACY_ACCOUNT_ID,
      name: input.settings.locale === "fa" ? "حساب پیش‌فرض" : "Default account",
      bank: "",
      currency: input.settings.currency,
      type: "other",
      openingBalance: null,
    }, now));
  }

  const transactions = input.transactions.map((tx) => {
    const next = { ...tx };
    if (next.kind === "transfer") {
      next.fromAccount = resolveEndpoint(next.fromAccount, accounts);
      next.toAccount = resolveEndpoint(next.toAccount, accounts);
    } else if (!next.smsBalanceOnly && !next.accountId && defaultAccountId) {
      next.accountId = defaultAccountId;
      assigned++;
    }
    return next;
  });

  const tags = input.tags?.length ? input.tags : DEFAULT_TAGS.map((tag, index) => ({
    id: `tag_default_${index + 1}`,
    name: tag.name,
    color: tag.color,
    createdAt: now,
    updatedAt: now,
  }));

  return {
    data: {
      transactions,
      accounts,
      holdings: input.holdings,
      settings: {
        ...input.settings,
        hideAmounts: input.settings.hideAmounts === true,
        budgetAlerts: input.settings.budgetAlerts !== false,
        browserNotifications: input.settings.browserNotifications === true,
      },
      budgets: input.budgets ?? [],
      goals: input.goals ?? [],
      contributions: input.contributions ?? [],
      tags,
      adjustments: input.adjustments ?? [],
      categoryMemory: input.categoryMemory ?? [],
      accountMappings: input.accountMappings ?? [],
    },
    report: {
      version: 2,
      completedAt: now,
      defaultAccountId,
      assignedTransactions: assigned,
      upgradedAccounts: accounts.length,
    },
  };
}
