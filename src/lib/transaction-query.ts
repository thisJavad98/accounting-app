import { categoryLabel } from "./categories";
import { addDays, type DayKey } from "./dates";
import { startOfDay } from "./date-input";
import { moneyToMinor, transactionCurrency } from "./finance";
import { toLatinDigits } from "./format";
import type { Account, CategoryId, Currency, Settings, Transaction } from "./types";
import type { Dictionary } from "./i18n";

export { currencies as TRANSACTION_CURRENCIES } from "./finance";
export type TransactionSort = "newest" | "oldest" | "highest" | "lowest";

export type TransactionFilters = {
  query?: string;
  from?: DayKey;
  through?: DayKey;
  kind?: Transaction["kind"] | "balance";
  minimum?: number;
  maximum?: number;
  currency?: Currency;
  category?: CategoryId;
  bank?: string;
  account?: string;
  source?: NonNullable<Transaction["source"]>;
  classification?: "necessary" | "unnecessary";
  tag?: string;
  sort?: TransactionSort;
};

const BANK_ALIASES = [
  ["ملت", "mellat", "melat"], ["ملی", "melli", "meli"], ["صادرات", "saderat"],
  ["تجارت", "tejarat"], ["سپه", "sepah"], ["پاسارگاد", "pasargad"], ["سامان", "saman"],
  ["پارسیان", "parsian"], ["رسالت", "resalat", "resaalat"], ["آینده", "ayandeh"], ["شهر", "shahr"],
  ["مسکن", "maskan"], ["کشاورزی", "keshavarzi"], ["رفاه", "refah"], ["اقتصاد نوین", "eghtesad novin"],
  ["سینا", "sina"], ["کارآفرین", "karafarin"], ["خاورمیانه", "middle east"], ["توسعه تعاون", "tosee taavon"],
  ["مهر ایران", "mehr iran"], ["بلو", "blu", "blubank"], ["ویپاد", "wepod"],
];

export function normalizeSearchText(text: string): string {
  return toLatinDigits(text.normalize("NFKC").toLowerCase())
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ۀة]/g, "ه")
    .replace(/[\u0640\u064b-\u065f\u0670\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\s\u200c\u200d]+/g, " ")
    .trim();
}

const aliasesByBank = new Map(BANK_ALIASES.flatMap((aliases) => aliases.map((alias) => [normalizeSearchText(alias), aliases] as const)));

function normalizedBank(bank: string) {
  return normalizeSearchText(bank).replace(/^(?:بانک|bank)\s+|\s+(?:بانک|bank)$/g, "");
}

function bankKey(bank: string) {
  const key = normalizedBank(bank);
  return aliasesByBank.get(key)?.[0] ?? key;
}

function comparableCurrency(currency: Currency): Currency {
  return currency === "IRT" ? "IRR" : currency;
}

export type TransactionIndexEntry = {
  tx: Transaction;
  text: string;
  amountText: string[];
  currencyGroup: Currency;
  comparableAmount: number;
  bankKeys: string[];
  accountKeys: string[];
};

type Option = { key: string; label: string };

/** Build the searchable text and relationship lookups once for each ledger snapshot. */
export function indexTransactions(transactions: Transaction[], settings: Settings, accounts: Account[], labels: Record<"fa" | "en", Dictionary>) {
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const bankOptions = new Map<string, string>();
  const accountOptions = new Map<string, string>();
  const categories = new Map(settings.customCategories.map((category) => [category.id, category.name]));

  function getAccount(value: string) {
    const account = accountsById.get(value);
    const key = account ? `id:${account.id}` : `legacy:${normalizeSearchText(value)}`;
    const label = account?.name ?? value;
    const bank = account?.bank ?? "";
    const text = [label, bank, account?.identifier ?? ""];
    return { key, label, bank, text };
  }

  const entries = transactions.map((tx): TransactionIndexEntry => {
    const currency = transactionCurrency(tx, settings.currency);
    const currencyGroup = comparableCurrency(currency);
    const comparableAmount = tx.amountMinor ?? moneyToMinor(tx.amount, currency) ?? 0;
    const amountText = [String(tx.amount)];
    if (currency === "IRR") amountText.push(String(comparableAmount / 10));
    if (currency === "IRT") amountText.push(String(comparableAmount));
    const accountRefs = [...new Set([tx.accountId, tx.fromAccount, tx.toAccount].filter((value): value is string => !!value?.trim()))].map(getAccount);
    for (const account of accountRefs) accountOptions.set(account.key, account.label);
    const banks = [...new Set([tx.bank, ...accountRefs.map((account) => account.bank)].map((bank) => bank.trim()).filter(Boolean))];
    const bankKeys: string[] = [];
    const bankText: string[] = [];
    for (const bank of banks) {
      const key = bankKey(bank);
      if (!key) continue;
      bankOptions.set(key, bank);
      bankKeys.push(key);
      bankText.push(bank, ...(aliasesByBank.get(key) ?? []));
    }
    const categoryLabels = categories.has(tx.category) ? [categories.get(tx.category) ?? ""] : [
      categoryLabel(tx.category, labels.fa.categories, []), categoryLabel(tx.category, labels.en.categories, []),
    ];
    const text = normalizeSearchText([
      tx.title, tx.note, ...categoryLabels, ...bankText, ...accountRefs.flatMap((account) => account.text),
      currency, labels.fa.currencies[currency], labels.en.currencies[currency], ...amountText,
    ].join(" ")).replace(/(?<=\d)[,٬](?=\d{3}\b)/g, "");
    return { tx, text, amountText, currencyGroup, comparableAmount, bankKeys, accountKeys: accountRefs.map((account) => account.key) };
  });
  const options = (values: Map<string, string>): Option[] => [...values].map(([key, label]) => ({ key, label }));
  return { entries, banks: options(bankOptions), accounts: options(accountOptions) };
}

export function queryTransactions(entries: TransactionIndexEntry[], filters: TransactionFilters): Transaction[] {
  const query = normalizeSearchText(filters.query ?? "").replace(/٫/g, ".");
  const possibleAmount = query.replace(/^[+\-−]\s*/, "");
  const numeric = /^(?:\d+|\d{1,3}(?:[,٬ ]\d{3})+)(?:\.\d+)?$/.test(possibleAmount);
  const amountQuery = numeric ? String(Number(possibleAmount.replace(/[,٬ ]/g, ""))) : "";
  const tokens = query.replace(/(?<=\d)[,٬](?=\d{3}\b)/g, "").split(" ").filter(Boolean);
  const from = filters.from ? startOfDay(filters.from) : -Infinity;
  const until = filters.through ? startOfDay(addDays(filters.through, 1)) : Infinity;
  const group = filters.currency ? comparableCurrency(filters.currency) : null;
  const minimum = filters.minimum;
  const maximum = filters.maximum;

  return entries.filter((entry) => {
    const { tx } = entry;
    return tx.at >= from && tx.at < until &&
      (!filters.kind || (tx.smsBalanceOnly ? "balance" : tx.kind) === filters.kind) &&
      (!filters.category || tx.category === filters.category) &&
      (!filters.bank || entry.bankKeys.includes(filters.bank)) &&
      (!filters.account || entry.accountKeys.includes(filters.account)) &&
      (!filters.source || (tx.source ?? "legacy") === filters.source) &&
      (!filters.classification || (!tx.smsBalanceOnly && tx.kind === "expense" && !!tx.unnecessary === (filters.classification === "unnecessary"))) &&
      (!filters.tag || !!tx.tags?.includes(filters.tag) || !!tx.splits?.some((split) => split.category === filters.tag)) &&
      (minimum === undefined || (entry.currencyGroup === group && entry.comparableAmount >= minimum)) &&
      (maximum === undefined || (entry.currencyGroup === group && entry.comparableAmount <= maximum)) &&
      (numeric ? entry.amountText.includes(amountQuery) || entry.text.split(/[^\d.]+/).includes(amountQuery) : tokens.every((token) => entry.text.includes(token)));
  }).sort((a, b) => {
    const newest = b.tx.at - a.tx.at || a.tx.id.localeCompare(b.tx.id);
    switch (filters.sort) {
      case "oldest": return a.tx.at - b.tx.at || a.tx.id.localeCompare(b.tx.id);
      case "highest": return a.currencyGroup.localeCompare(b.currencyGroup) || b.comparableAmount - a.comparableAmount || newest;
      case "lowest": return a.currencyGroup.localeCompare(b.currencyGroup) || a.comparableAmount - b.comparableAmount || newest;
      default: return newest;
    }
  }).map(({ tx }) => tx);
}
