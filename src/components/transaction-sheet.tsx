"use client";

import { ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, Trash } from "@phosphor-icons/react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { formatDateInput, formatTimeInput, parseDateInput, parseLocalTimestamp } from "@/lib/date-input";
import { dayKey, formatDayLong, formatTime, fromDayKey, todayKey } from "@/lib/dates";
import { categoryLabel } from "@/lib/categories";
import { moneyToMinor, transactionCurrency } from "@/lib/finance";
import { formatMoney, newId, parseAmountInput } from "@/lib/format";
import { navigateWithRouter } from "@/lib/offline";
import { suggestCategory } from "@/lib/category-suggest";
import { normalizeSearchText, TRANSACTION_CURRENCIES } from "@/lib/transaction-query";
import type { Account, CategoryId, Currency, Transaction, TransactionSplit, TxKind } from "@/lib/types";
import { v2 } from "@/lib/v2-copy";
import { CategoryPicker } from "./category-picker";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
import { useStore, type TxSheetDraft } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { TransactionTimeField } from "./transaction-time-field";
import { chipClass, dangerButton, ghostButton, inputClass, primaryButton } from "./ui";

const NEW_ACCOUNT = "__new";

const editorCopy = {
  fa: {
    date: "تاریخ", time: "ساعت", currency: "واحد پول", noAccount: "بدون حساب", newAccount: "ایجاد حساب جدید",
    accountName: "نام حساب", accountNameError: "نام حساب را وارد کنید.", bank: "بانک (اختیاری)",
    invalidDate: "تاریخ معتبری وارد کنید.", invalidTime: "ساعت معتبری وارد کنید.",
    invalidAmount: "مبلغ مثبت و معتبری برای این واحد وارد کنید.", accountCurrency: "واحد پول تراکنش و حساب باید سازگار باشند.",
    description: "توضیحات و یادداشت", classification: "ضرورت هزینه", necessary: "ضروری", unnecessary: "غیرضروری",
    saving: "در حال ذخیره…", balance: "گزارش موجودی",
  },
  en: {
    date: "Date", time: "Time", currency: "Currency", noAccount: "No account", newAccount: "Create an account",
    accountName: "Account name", accountNameError: "Enter an account name.", bank: "Bank (optional)",
    invalidDate: "Enter a valid date.", invalidTime: "Enter a valid time.",
    invalidAmount: "Enter a valid positive amount for this currency.", accountCurrency: "The transaction and account currencies must be compatible.",
    description: "Description and notes", classification: "Expense classification", necessary: "Necessary", unnecessary: "Unnecessary",
    saving: "Saving…", balance: "Balance statement",
  },
};

function currenciesMatch(a: Currency, b: Currency) {
  return a === b || (["IRR", "IRT"].includes(a) && ["IRR", "IRT"].includes(b));
}

function defaultTimestamp(day: string) {
  if (day === todayKey()) return Date.now();
  const date = fromDayKey(day);
  const now = new Date();
  date.setHours(now.getHours(), now.getMinutes(), 0, 0);
  return date.getTime();
}

function SmsDetails({ tx }: { tx: Transaction }) {
  const { t, settings, accounts } = useStore();
  const locale = settings.locale;
  const currency = transactionCurrency(tx, settings.currency);
  const recordedAt = tx.smsAt ?? (tx.source === "sms" ? undefined : tx.at);
  const balanceCurrency = tx.balanceCurrency ?? currency;
  const identifier = tx.smsAccountSuffix || accounts.find((account) => account.id === tx.accountId)?.identifier;
  const fields = [
    { label: t.form.bank, value: tx.bank },
    { label: t.form.when, value: recordedAt === undefined ? "" : `${formatDayLong(dayKey(new Date(recordedAt)), locale)}  ${formatTime(recordedAt, locale)}` },
    { label: t.form.balance, value: tx.balance === null ? "" : `${formatMoney(tx.balance, locale, balanceCurrency)} ${t.currencies[balanceCurrency]}` },
    { label: t.form.account, value: identifier ? `**${identifier.slice(-4)}` : "" },
  ].filter((field) => field.value);

  if (!fields.length) return null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4 text-brand-ink">
      <p className="text-sm font-semibold">{locale === "fa" ? "اطلاعات ثبت پیامک" : "SMS import details"}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {fields.map((field) => (
          <div key={field.label} className="flex min-w-0 flex-col">
            <dt className="text-xs opacity-75">{field.label}</dt>
            <dd className="break-words font-semibold">{field.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function AccountField({
  id,
  label,
  value,
  onChange,
  suggestions,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: { id: string; label: string }[];
  error?: string;
}) {
  const { t } = useStore();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        value={suggestions.find((item) => item.id === value)?.label ?? value}
        maxLength={40}
        autoComplete="off"
        dir="auto"
        placeholder={t.form.accountPlaceholder}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClass}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {suggestions.map(({ id, label: name }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={chipClass(value === id)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TransactionSheet({
  id,
  defaultKind = "expense",
  defaultCategory = "other",
  draft,
}: {
  id: string | null;
  defaultKind?: TxKind;
  defaultCategory?: CategoryId;
  draft?: TxSheetDraft;
}) {
  const {
    t,
    settings,
    transactions,
    accounts,
    tags,
    categoryMemory,
    selectedDay,
    closeSheet,
    saveTransaction,
    deleteTransaction,
    notify,
    beginCategoryReturn,
  } = useStore();
  const planner = v2[settings.locale];
  const router = useRouter();
  const pathname = usePathname();
  const locale = settings.locale;
  const words = editorCopy[locale];
  const [existing] = useState(() => id ? transactions.find((tx) => tx.id === id) ?? null : null);

  const [kind, setKind] = useState<TxKind>(draft?.kind ?? existing?.kind ?? defaultKind);
  const [currency, setCurrency] = useState<Currency>(draft?.currency ?? (existing ? transactionCurrency(existing, settings.currency) : settings.currency));
  const [initialAt] = useState(() => existing?.at ?? defaultTimestamp(selectedDay));
  const [dateText, setDateText] = useState(() => draft?.dateText ?? formatDateInput(dayKey(new Date(initialAt)), locale));
  const [timeText, setTimeText] = useState(() => draft?.timeText ?? formatTimeInput(initialAt));
  const [amountText, setAmountText] = useState(() => {
    if (draft) return draft.amountText;
    return existing
      ? formatMoney(existing.amount, locale, currency)
      : "";
  });
  const [title, setTitle] = useState(draft?.title ?? existing?.title ?? "");
  const [note, setNote] = useState(draft?.note ?? existing?.note ?? "");
  const [category, setCategory] = useState<CategoryId>(
    draft ? defaultCategory : (existing?.category ?? defaultCategory),
  );
  const [unnecessary, setUnnecessary] = useState<boolean>(
    draft?.unnecessary ?? !!existing?.unnecessary,
  );
  const [accountId, setAccountId] = useState(draft?.accountId ?? existing?.accountId ?? "");
  const [selectedTags, setSelectedTags] = useState<string[]>(draft?.tags ?? existing?.tags ?? []);
  const [splitOn, setSplitOn] = useState(!!existing?.splits?.length);
  const [splits, setSplits] = useState<{ category: CategoryId; amountText: string; note: string }[]>(
    () => existing?.splits?.map((split) => ({ category: split.category, amountText: String(split.amount), note: split.note ?? "" })) ?? [],
  );
  const existingFee = existing?.transferId ? transactions.find((row) => row.transferId === existing.transferId && row.transferFee) : undefined;
  const [feeText, setFeeText] = useState(draft?.feeText ?? (existingFee ? formatMoney(existingFee.amount, locale, currency) : ""));
  const [dismissedSuggestion, setDismissedSuggestion] = useState(false);
  const [accountName, setAccountName] = useState(draft?.accountName ?? "");
  const [bank, setBank] = useState(draft?.bank ?? existing?.bank ?? "");
  const [fromAccount, setFromAccount] = useState(
    () =>
      draft?.fromAccount ??
      (existing?.kind === "transfer" ? existing.fromAccount ?? "" : existing?.kind === "expense" ? existing.accountId || existing.bank : ""),
  );
  const [toAccount, setToAccount] = useState(
    () =>
      draft?.toAccount ??
      (existing?.kind === "transfer" ? existing.toAccount ?? "" : existing?.kind === "income" ? existing.accountId || existing.bank : ""),
  );
  const balanceOnly = !!existing?.smsBalanceOnly;
  const transfer = kind === "transfer" && !balanceOnly;
  const storedAccount = accounts.find((account) => account.id === accountId);
  const recentTransactions = useMemo(() => [...transactions].sort((a, b) => b.at - a.at), [transactions]);

  const knownAccounts = useMemo(() => {
    const seen = new Set(accounts.flatMap((account) => [normalizeSearchText(account.name), normalizeSearchText(account.id)]));
    const result = accounts.map(({ id, name }) => ({ id, label: name }));
    const limit = result.length + 6;
    for (const tx of recentTransactions) {
      for (const name of [tx.fromAccount, tx.toAccount, tx.bank]) {
        const label = name?.trim();
        if (!label || result.length >= limit) continue;
        const key = normalizeSearchText(label);
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({ id: label, label });
      }
      if (result.length >= limit) break;
    }
    return result;
  }, [accounts, recentTransactions]);

  function openCreateCategory() {
    beginCategoryReturn({
      returnPath: pathname || "/app",
      sheet: {
        type: "tx",
        id,
        kind,
        category,
        draft: { kind, amountText, title, note, unnecessary, fromAccount, toAccount, currency, dateText, timeText, accountId, accountName, bank, tags: selectedTags, feeText },
      },
    });
    navigateWithRouter(router, "/app/settings/categories?new=1");
  }
  const [errors, setErrors] = useState<{
    amount?: boolean;
    title?: boolean;
    from?: boolean;
    to?: boolean;
    same?: boolean;
    date?: boolean;
    time?: boolean;
    accountCurrency?: boolean;
    accountName?: boolean;
  }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const ids = useId();

  const fromBank = !!existing && !existing.title && (existing.source === "sms" || !!existing.bank);
  const heading = fromBank ? t.form.newSms : existing ? t.form.editTx : t.form.newTx;

  const recentTitles = useMemo(() => {
    const seen = new Set<string>();
    const result: { title: string; category: CategoryId }[] = [];
    for (const tx of recentTransactions) {
      const key = tx.title.trim();
      if (!key || tx.kind !== kind || seen.has(key)) continue;
      seen.add(key);
      result.push({ title: key, category: tx.category });
      if (result.length === 6) break;
    }
    return result;
  }, [recentTransactions, kind]);

  function resolveAccount(value: string) {
    const trimmed = value.trim();
    if (accounts.some((account) => account.id === trimmed)) return trimmed;
    const matched = accounts.filter((account) => normalizeSearchText(account.name) === normalizeSearchText(trimmed));
    return matched.length === 1 ? matched[0].id : trimmed;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || (id && !existing)) return;
    const amount = balanceOnly ? 0 : parseAmountInput(amountText, currency);
    const amountMinor = amount === null ? null : moneyToMinor(amount, currency);
    const date = parseDateInput(dateText, locale);
    const timestamp = parseLocalTimestamp(dateText, timeText, locale);
    const from = resolveAccount(fromAccount);
    const to = resolveAccount(toAccount);
    const creatingAccount = !transfer && accountId === NEW_ACCOUNT;
    const accountCurrency = transfer
      ? accounts.some((account) => [from, to].includes(account.id) && !currenciesMatch(account.currency, currency))
      : !!storedAccount && !currenciesMatch(storedAccount.currency, currency);
    const nextErrors = {
      amount: amountMinor === null || (!balanceOnly && amountMinor <= 0),
      title: !transfer && !title.trim(),
      from: transfer && !from,
      to: transfer && !to,
      same: transfer && !!from && normalizeSearchText(from) === normalizeSearchText(to),
      date: !date,
      time: !!date && timestamp === null,
      accountCurrency,
      accountName: creatingAccount && !accountName.trim(),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean) || amount === null || amountMinor === null || timestamp === null) return;

    const account: Account | undefined = creatingAccount ? {
      id: `acct_${newId()}`, name: accountName.trim(), bank: bank.trim(), currency,
    } : undefined;
    const sameTimestamp = date === dayKey(new Date(initialAt)) && formatTimeInput(timestamp) === formatTimeInput(initialAt);
    const label = (value: string) => accounts.find((account) => account.id === value)?.name ?? value;
    const linked = transfer ? (existing?.kind === "transfer" ? existing.accountId : undefined) : account?.id || accountId || undefined;

    let splitRows: TransactionSplit[] | undefined;
    if (splitOn && kind === "expense" && !balanceOnly) {
      splitRows = [];
      let sum = 0;
      for (const row of splits) {
        const splitAmount = parseAmountInput(row.amountText, currency);
        const splitMinor = splitAmount === null ? null : moneyToMinor(splitAmount, currency);
        if (splitAmount === null || splitMinor === null || splitMinor <= 0 || !row.category) {
          setErrors((current) => ({ ...current, amount: true }));
          return;
        }
        sum += splitMinor;
        splitRows.push({ category: row.category, amount: splitAmount, amountMinor: splitMinor, note: row.note.trim() || undefined });
      }
      if (sum !== amountMinor) {
        notify(planner.splitHint, "error");
        return;
      }
    }
    const fee = transfer && feeText.trim() ? parseAmountInput(feeText, currency) : null;
    if (transfer && feeText.trim() && (fee === null || fee < 0)) {
      setErrors((current) => ({ ...current, amount: true }));
      return;
    }
    const tx: Transaction = {
      ...existing,
      id: existing?.id ?? newId(),
      kind,
      amount,
      amountMinor,
      originalCurrency: currency,
      accountId: linked,
      at: sameTimestamp ? initialAt : timestamp,
      title: title.trim() || (transfer ? t.form.transferTitle(label(from), label(to)) : ""),
      note: note.trim(),
      category: transfer || balanceOnly ? "transfer" : category === "transfer" ? "other" : category,
      bank: existing?.source === "sms" || existing?.balance != null ? existing.bank : account?.bank ?? storedAccount?.bank ?? existing?.bank ?? "",
      balance: existing?.balance ?? null,
      source: existing?.source ?? (existing ? "legacy" : "manual"),
      unnecessary: kind === "expense" && !balanceOnly && unnecessary ? true : undefined,
      fromAccount: transfer ? from : undefined,
      toAccount: transfer ? to : undefined,
      tags: selectedTags.length ? selectedTags : undefined,
      splits: splitRows,
      transferId: transfer ? existing?.transferId ?? undefined : existing?.transferId,
    };
    setSaving(true);
    try {
      if (await saveTransaction(tx, account, transfer ? { fee: fee && fee > 0 ? fee : null } : undefined)) {
        notify(t.toast.saved);
        closeSheet();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet title={heading} description={fromBank ? t.form.newSmsBody : undefined} onClose={() => { if (!saving) closeSheet(); }}>
      <form onSubmit={submit} className="flex flex-col gap-6" noValidate aria-busy={saving}>
        {existing && (fromBank || existing.source === "sms") && (
          <SmsDetails tx={existing} />
        )}

        {balanceOnly ? <p className="text-sm font-semibold text-muted">{words.balance}</p> : (
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="sr-only">{t.form.kind}</legend>
            <div className="grid grid-cols-3 gap-1 rounded-full bg-sunken p-1">
            {(["expense", "income", "transfer"] as const).map((value) => {
              const active = kind === value;
              const Glyph =
                value === "expense" ? ArrowUpRight : value === "income" ? ArrowDownLeft : ArrowsLeftRight;
              return (
                <label
                  key={value}
                  className={`inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-brand ${
                    active ? "bg-surface text-ink shadow-sm" : "text-muted"
                  }`}
                >
                  <input
                    type="radio"
                    name={`${ids}-kind`}
                    value={value}
                    checked={active}
                    onChange={() => { setKind(value); setErrors({}); }}
                    className="sr-only"
                  />
                  <Glyph size={18} weight="bold" className={active ? "text-brand" : ""} aria-hidden />
                  {t.form[value]}
                </label>
              );
            })}
            </div>
            {transfer && <p className="text-sm text-muted">{t.form.transferHint}</p>}
          </fieldset>
        )}

        {!balanceOnly && (
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <label htmlFor={`${ids}-amount`} className="text-sm font-semibold">{t.form.amount}</label>
              <input
                id={`${ids}-amount`}
                inputMode={currency === "IRR" ? "numeric" : "decimal"}
                autoComplete="off"
                data-autofocus={!existing ? "" : undefined}
                value={amountText}
                onChange={(event) => {
                  setAmountText(event.target.value);
                  setErrors((current) => ({ ...current, amount: false }));
                }}
                onBlur={() => {
                  const amount = parseAmountInput(amountText, currency);
                  if (amount !== null) setAmountText(formatMoney(amount, locale, currency));
                }}
                aria-invalid={!!errors.amount}
                aria-describedby={errors.amount ? `${ids}-amount-error` : undefined}
                className={`${inputClass} font-bold tabular-nums`}
              />
              {errors.amount && <p id={`${ids}-amount-error`} className="text-sm font-medium text-danger">{words.invalidAmount}</p>}
            </div>
            <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
              {words.currency}
              <FieldSelect
                value={currency}
                onChange={(event) => {
                  setCurrency(event.target.value as Currency);
                  setErrors((current) => ({ ...current, amount: false, accountCurrency: false }));
                }}
              >
                {TRANSACTION_CURRENCIES.map((value) => <option value={value} key={value}>{t.currencies[value]}</option>)}
              </FieldSelect>
            </label>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <TransactionDateField id={`${ids}-date`} label={words.date} locale={locale} value={dateText} onChange={(value) => { setDateText(value); setErrors((current) => ({ ...current, date: false })); }} error={errors.date ? words.invalidDate : undefined} />
          <TransactionTimeField
            id={`${ids}-time`}
            label={words.time}
            value={timeText}
            locale={locale}
            error={errors.time ? words.invalidTime : undefined}
            onChange={(value) => { setTimeText(value); setErrors((current) => ({ ...current, time: false })); }}
          />
        </div>

        {transfer && (
          <>
            <AccountField
              id={`${ids}-from`}
              label={t.form.fromAccount}
              value={fromAccount}
              onChange={(value) => {
                setFromAccount(value);
                setErrors((e) => ({ ...e, from: false, same: false }));
              }}
              suggestions={knownAccounts}
              error={errors.from ? t.form.fromError : undefined}
            />
            <AccountField
              id={`${ids}-to`}
              label={t.form.toAccount}
              value={toAccount}
              onChange={(value) => {
                setToAccount(value);
                setErrors((e) => ({ ...e, to: false, same: false }));
              }}
              suggestions={knownAccounts}
              error={errors.to ? t.form.toError : errors.same ? t.form.sameAccountError : undefined}
            />
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {planner.fee}
              <input value={feeText} onChange={(event) => setFeeText(event.target.value)} inputMode="decimal" className={inputClass} />
            </label>
          </>
        )}
        {!transfer && (
          <div className="flex flex-col gap-3">
            <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
              {t.form.account}
              <FieldSelect
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value);
                  setErrors((current) => ({ ...current, accountCurrency: false, accountName: false }));
                }}
                aria-invalid={!!errors.accountCurrency}
                aria-describedby={errors.accountCurrency ? `${ids}-account-error` : undefined}
              >
                <option value="">{words.noAccount}</option>
                {accounts.map((account) => <option value={account.id} key={account.id}>{account.name} · {t.currencies[account.currency]}</option>)}
                {existing?.accountId && !accounts.some((account) => account.id === existing.accountId) && (
                  <option value={existing.accountId}>{existing.bank || existing.accountId}</option>
                )}
                <option value={NEW_ACCOUNT}>{words.newAccount}</option>
              </FieldSelect>
            </label>
            {accountId === NEW_ACCOUNT && (
              <>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {words.accountName}
                  <input value={accountName} maxLength={40} dir="auto" onChange={(event) => setAccountName(event.target.value)} aria-invalid={!!errors.accountName} aria-describedby={errors.accountName ? `${ids}-account-name-error` : undefined} className={inputClass} />
                </label>
                {errors.accountName && <p id={`${ids}-account-name-error`} className="text-sm font-medium text-danger">{words.accountNameError}</p>}
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {words.bank}
                  <input value={bank} maxLength={40} dir="auto" onChange={(event) => setBank(event.target.value)} className={inputClass} />
                </label>
              </>
            )}
          </div>
        )}
        {errors.accountCurrency && <p id={`${ids}-account-error`} role="alert" className="text-sm font-medium text-danger">{words.accountCurrency}</p>}

        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-title`} className="text-sm font-semibold">
            {t.form.titleLabel}
          </label>
          <input
            id={`${ids}-title`}
            value={title}
            data-autofocus={fromBank ? "" : undefined}
            maxLength={60}
            dir="auto"
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((e) => ({ ...e, title: false }));
            }}
            aria-invalid={!!errors.title}
            aria-describedby={`${ids}-title-help`}
            className={inputClass}
          />
          {errors.title ? (
            <p id={`${ids}-title-help`} className="text-sm font-medium text-danger">
              {t.form.titleError}
            </p>
          ) : (
            <p id={`${ids}-title-help`} className="text-sm text-muted">
              {transfer ? t.form.titleOptional : t.form.titleHelper}
            </p>
          )}
          {!transfer && recentTitles.length > 0 && (
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pt-1" aria-label={t.form.recent}>
              {recentTitles.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    setTitle(item.title);
                    setCategory(item.category);
                    setErrors((e) => ({ ...e, title: false }));
                  }}
                  className={chipClass(title.trim() === item.title)}
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={`${ids}-note`} className="text-sm font-semibold">
            {words.description}
          </label>
          <textarea
            id={`${ids}-note`}
            value={note}
            rows={2}
            maxLength={160}
            dir="auto"
            onChange={(event) => setNote(event.target.value)}
            aria-describedby={`${ids}-note-help`}
            className={`${inputClass} resize-none leading-relaxed`}
          />
          <p id={`${ids}-note-help`} className="text-sm text-muted">
            {locale === "fa" ? "اختیاری" : "Optional"}
          </p>
        </div>

        {!transfer && !balanceOnly && (
          <CategoryPicker value={category} onChange={setCategory} onCreateNew={openCreateCategory} />
        )}
        {!transfer && !balanceOnly && !dismissedSuggestion && (() => {
          const suggestion = suggestCategory({
            title, note, kind, history: transactions, memory: categoryMemory, customs: settings.customCategories,
          });
          if (!suggestion || suggestion.category === category) return null;
          return (
            <div className="rounded-2xl bg-brand-soft p-3 text-sm">
              <p className="font-semibold">{planner.suggestion}: {categoryLabel(suggestion.category, t.categories, settings.customCategories)}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="font-semibold text-brand-ink" onClick={() => setCategory(suggestion.category)}>{planner.accept}</button>
                <button type="button" className="text-muted" onClick={() => setDismissedSuggestion(true)}>{planner.reject}</button>
              </div>
            </div>
          );
        })()}
        {kind === "expense" && !balanceOnly && (
          <fieldset className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={splitOn} onChange={(event) => {
                setSplitOn(event.target.checked);
                if (event.target.checked && !splits.length) setSplits([{ category, amountText, note: "" }]);
              }} />
              {planner.splitToggle}
            </label>
            {splitOn && (
              <>
                <p className="text-xs text-muted">{planner.splitHint}</p>
                {splits.map((row, index) => (
                  <div key={index} className="grid grid-cols-[1fr_7rem] gap-2">
                    <FieldSelect value={row.category} onChange={(event) => setSplits((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, category: event.target.value } : item))}>
                      {(["food", "grocery", "transport", "shopping", "bills", "health", "fun", "home", "other"] as const).map((id) => (
                        <option key={id} value={id}>{categoryLabel(id, t.categories, settings.customCategories)}</option>
                      ))}
                    </FieldSelect>
                    <input className={inputClass} value={row.amountText} onChange={(event) => setSplits((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, amountText: event.target.value } : item))} inputMode="decimal" />
                  </div>
                ))}
                <button type="button" className="text-sm font-semibold text-brand" onClick={() => setSplits((current) => [...current, { category: "other", amountText: "", note: "" }])}>{planner.addSplit}</button>
              </>
            )}
          </fieldset>
        )}
        {tags.length > 0 && (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 w-full text-sm font-semibold">{planner.tags}</legend>
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={`rounded-full px-3 py-2 text-sm ${selectedTags.includes(tag.id) ? "bg-brand text-on-brand" : "bg-sunken"}`}
                onClick={() => setSelectedTags((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id])}
              >
                {tag.name}
              </button>
            ))}
          </fieldset>
        )}

        {kind === "expense" && !balanceOnly && (
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-semibold">{words.classification}</legend>
            {([false, true] as const).map((value) => (
              <label key={String(value)} className={`${chipClass(unnecessary === value)} cursor-pointer focus-within:ring-2 focus-within:ring-brand`}>
                <input type="radio" name={`${ids}-unnecessary`} checked={unnecessary === value} onChange={() => setUnnecessary(value)} className="sr-only" />
                {value ? words.unnecessary : words.necessary}
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button type="submit" disabled={saving || (!!id && !existing)} className={primaryButton}>
            {saving ? words.saving : t.form.save}
          </button>
          {existing && (
            <div className={`grid gap-2 ${fromBank ? "grid-cols-2" : "grid-cols-1"}`}>
              {fromBank && (
                <button type="button" onClick={closeSheet} className={ghostButton}>
                  {t.form.later}
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  setSaving(true);
                  try {
                    if (await deleteTransaction(existing.id)) closeSheet();
                  } finally {
                    setSaving(false);
                  }
                }}
                disabled={saving}
                className={confirmDelete ? dangerButton : ghostButton}
              >
                <Trash size={18} aria-hidden />
                {confirmDelete ? t.form.confirmDelete : t.form.delete}
              </button>
              {confirmDelete && <button type="button" className={ghostButton} disabled={saving} onClick={() => setConfirmDelete(false)}>{t.form.cancel}</button>}
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}
