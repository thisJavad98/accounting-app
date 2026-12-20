"use client";

import { Trash } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { formatDateInput, formatTimeInput, parseDateInput, parseLocalTimestamp } from "@/lib/date-input";
import { dayKey } from "@/lib/dates";
import { isIranianCurrency } from "@/lib/finance";
import { formatMoney, formatMoneyInput, isIntegerCurrency, localizeDigits, newId, parseAmountInput } from "@/lib/format";
import { TRANSACTION_CURRENCIES } from "@/lib/transaction-query";
import type { Account, Currency } from "@/lib/types";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { TransactionTimeField } from "./transaction-time-field";
import { dangerButton, ghostButton, inputClass, primaryButton } from "./ui";

const NEW_ACCOUNT = "__new";

function parseSignedBalance(text: string, currency: Currency): number | null {
  const normalized = text.trim().replace(/^−/, "-");
  const negative = normalized.startsWith("-");
  const value = parseAmountInput(negative ? normalized.slice(1) : normalized, currency);
  if (value === null) return null;
  return negative ? -value : value;
}

function currenciesMatch(a: Currency, b: Currency) {
  return a === b || (isIranianCurrency(a) && isIranianCurrency(b));
}

export function BalanceSheet({ id }: { id: string | null }) {
  const { t, settings, transactions, accounts, closeSheet, saveBalance, deleteBalance, notify } = useStore();
  const locale = settings.locale;
  const copy = t.inventory;
  const ids = useId();
  const [existing] = useState(() => id ? transactions.find((tx) => tx.id === id) ?? null : null);
  const standalone = !existing || !!existing.smsBalanceOnly;
  const initialCurrency = existing?.balanceCurrency ?? existing?.originalCurrency ?? settings.currency;
  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [balanceText, setBalanceText] = useState(() => existing?.balance == null ? "" : formatMoney(existing.balance, locale, initialCurrency));
  const [accountId, setAccountId] = useState(existing?.accountId ?? "");
  const [accountName, setAccountName] = useState("");
  const [bank, setBank] = useState(() => localizeDigits(existing?.bank ?? "", locale));
  const [initialAt] = useState(() => existing?.smsImportMethod ? existing.at : existing?.smsAt ?? existing?.at ?? Date.now());
  const [dateText, setDateText] = useState(() => formatDateInput(dayKey(new Date(initialAt)), locale));
  const [timeText, setTimeText] = useState(() => formatTimeInput(initialAt));
  const [errors, setErrors] = useState<{ balance?: boolean; account?: boolean; date?: boolean; time?: boolean; currency?: boolean }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const storedAccount = accounts.find((account) => account.id === accountId);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || (id && !existing) || (existing && existing.balance === null)) return;
    const balance = parseSignedBalance(balanceText, currency);
    const date = parseDateInput(dateText, locale);
    const timestamp = parseLocalTimestamp(dateText, timeText, locale);
    const creatingAccount = standalone && accountId === NEW_ACCOUNT;
    const selected = creatingAccount ? undefined : storedAccount;
    const nextErrors = {
      balance: balance === null,
      account: standalone && !accountId,
      date: standalone && !date,
      time: standalone && !!date && timestamp === null,
      currency: !!selected && !currenciesMatch(selected.currency, currency),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean) || balance === null || (standalone && timestamp === null)) return;
    if (creatingAccount && !accountName.trim()) {
      setErrors((current) => ({ ...current, account: true }));
      return;
    }

    const account: Account | undefined = creatingAccount ? {
      id: `acct_${newId()}`,
      name: accountName.trim(),
      bank: bank.trim(),
      currency,
    } : undefined;
    setSaving(true);
    try {
      if (await saveBalance({
        id: existing?.id ?? newId(),
        expectedVersion: existing?.updatedAt,
        balance,
        balanceCurrency: currency,
        at: standalone ? timestamp ?? Date.now() : existing?.at ?? Date.now(),
        accountId: standalone ? account?.id ?? (accountId || undefined) : existing?.accountId,
        bank: standalone ? account?.bank ?? selected?.bank ?? bank.trim() : existing?.bank,
        title: standalone ? (existing?.title || account?.name || selected?.name || copy.unknownBank) : existing?.title,
      }, account)) {
        notify(t.toast.saved);
        closeSheet();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      title={existing ? copy.editBalance : copy.addBalance}
      description={copy.balanceHint}
      onClose={() => { if (!saving) closeSheet(); }}
    >
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate aria-busy={saving}>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={`${ids}-balance`} className="text-sm font-semibold">{t.form.balance}</label>
            <input
              id={`${ids}-balance`}
              inputMode={isIntegerCurrency(currency) ? "numeric" : "decimal"}
              autoComplete="off"
              data-autofocus=""
              dir="ltr"
              value={balanceText}
              onChange={(event) => {
                const next = event.target.value.trim().replace(/^−/, "-");
                const negative = next.startsWith("-");
                const formatted = formatMoneyInput(negative ? next.slice(1) : next, locale, currency);
                setBalanceText(negative ? `-${formatted}` : formatted);
                setErrors((current) => ({ ...current, balance: false }));
              }}
              aria-invalid={!!errors.balance}
              aria-describedby={errors.balance ? `${ids}-balance-error` : undefined}
              className={`${inputClass} font-bold tabular-nums`}
            />
            {errors.balance && <p id={`${ids}-balance-error`} className="text-sm font-medium text-danger">{copy.invalidBalance}</p>}
          </div>
          <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
            {t.confirmSms.balanceCurrency}
            <FieldSelect
              value={currency}
              onChange={(event) => {
                setCurrency(event.target.value as Currency);
                setErrors((current) => ({ ...current, balance: false, currency: false }));
              }}
            >
              {[...TRANSACTION_CURRENCIES, ...((TRANSACTION_CURRENCIES as readonly Currency[]).includes(currency) ? [] : [currency])].map((value) => (
                <option value={value} key={value}>{t.currencies[value]}</option>
              ))}
            </FieldSelect>
          </label>
        </div>

        {standalone && (
          <>
            <div className="flex flex-col gap-3">
              <TransactionDateField
                id={`${ids}-date`}
                label={locale === "fa" ? "تاریخ" : "Date"}
                locale={locale}
                value={dateText}
                onChange={(value) => { setDateText(value); setErrors((current) => ({ ...current, date: false })); }}
                error={errors.date ? (locale === "fa" ? "تاریخ معتبری وارد کنید." : "Enter a valid date.") : undefined}
              />
              <TransactionTimeField
                id={`${ids}-time`}
                label={locale === "fa" ? "ساعت" : "Time"}
                value={timeText}
                locale={locale}
                error={errors.time ? (locale === "fa" ? "ساعت معتبری وارد کنید." : "Enter a valid time.") : undefined}
                onChange={(value) => { setTimeText(value); setErrors((current) => ({ ...current, time: false })); }}
              />
            </div>
            <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold">
              {t.form.account}
              <FieldSelect
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value);
                  setErrors((current) => ({ ...current, account: false, currency: false }));
                }}
                aria-invalid={!!errors.account}
              >
                <option value="">{t.confirmSms.choose}</option>
                {accounts.map((account) => (
                  <option value={account.id} key={account.id}>{localizeDigits(account.name, locale)} · {t.currencies[account.currency]}</option>
                ))}
                {existing?.accountId && !accounts.some((account) => account.id === existing.accountId) && (
                  <option value={existing.accountId}>{existing.bank || existing.accountId}</option>
                )}
                <option value={NEW_ACCOUNT}>{locale === "fa" ? "ایجاد حساب جدید" : "Create an account"}</option>
              </FieldSelect>
            </label>
            {accountId === NEW_ACCOUNT && (
              <>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {locale === "fa" ? "نام حساب" : "Account name"}
                  <input
                    value={accountName}
                    maxLength={40}
                    dir="auto"
                    onChange={(event) => setAccountName(localizeDigits(event.target.value, locale))}
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {locale === "fa" ? "بانک (اختیاری)" : "Bank (optional)"}
                  <input value={bank} maxLength={60} dir="auto" onChange={(event) => setBank(localizeDigits(event.target.value, locale))} className={inputClass} />
                </label>
              </>
            )}
            {errors.account && <p className="text-sm font-medium text-danger">{copy.accountRequired}</p>}
          </>
        )}
        {errors.currency && (
          <p role="alert" className="text-sm font-medium text-danger">
            {locale === "fa" ? "واحد مانده با واحد حساب انتخاب‌شده سازگار نیست." : "The balance currency must match the selected account."}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button type="submit" disabled={saving || (!!id && !existing)} className={primaryButton}>
            {saving ? (locale === "fa" ? "در حال ذخیره…" : "Saving…") : t.form.save}
          </button>
          {existing && (
            <>
              <button
                type="button"
                onClick={async () => {
                  if (!confirmDelete) return setConfirmDelete(true);
                  setSaving(true);
                  try {
                    if (await deleteBalance(existing.id, existing.updatedAt)) closeSheet();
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
              {confirmDelete && (
                <button type="button" className={ghostButton} disabled={saving} onClick={() => setConfirmDelete(false)}>
                  {t.form.cancel}
                </button>
              )}
            </>
          )}
        </div>
      </form>
    </Sheet>
  );
}
