"use client";

import { Bank, Check, Warning, X } from "@phosphor-icons/react";
import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { formatDateInput, formatTimeInput, parseLocalTimestamp } from "@/lib/date-input";
import { dayKey, formatDayLong } from "@/lib/dates";
import { convertMoney, currencies, isIranianCurrency } from "@/lib/finance";
import { formatAmountInput, formatMoney, formatMoneyInput, isIntegerCurrency, localizeDigits, newId, parseAmountInput } from "@/lib/format";
import type { SmsReview } from "@/lib/sms-intake";
import type { Account, CategoryId, Currency, Transaction, TxKind } from "@/lib/types";
import { bankBalanceExists } from "@/lib/inventory";
import { bankIcon, findBank } from "@/lib/sms/banks";
import { normalizeSearchText } from "@/lib/transaction-query";
import { AccountField, resolveAccountInput } from "./account-field";
import { Money } from "./money";
import { CategoryPicker } from "./category-picker";
import { FieldSelect } from "./field-select";
import { DeferredImage } from "./deferred-image";
import { Sheet } from "./sheet";
import { SpendingExclusion } from "./spending-exclusion";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { TransactionTimeField } from "./transaction-time-field";
import { chipClass, dangerButton, inputClass, primaryButton } from "./ui";

function parseValue(text: string, currency: Currency | "", signed: boolean): number | null {
  if (!currency) return null;
  const normalized = text.trim().replace(/^−/, "-");
  const negative = signed && normalized.startsWith("-");
  const value = parseAmountInput(negative ? normalized.slice(1) : normalized, currency);
  if (value === null || (!signed && value <= 0)) return null;
  return negative ? -value : value;
}

export function ConfirmSmsSheet({ tx, review, old }: { tx: Transaction; review: SmsReview; old?: boolean }) {
  const { t, settings, transactions, accounts, confirmSms, rejectSms } = useStore();
  const ids = useId();
  const locale = settings.locale;
  const copy = t.confirmSms;
  const statedDay = review.missingDate ? "" : formatDateInput(dayKey(new Date(tx.at)), locale);
  const [date, setDate] = useState(statedDay);
  const [time, setTime] = useState(review.clock ?? "");
  const initialCurrency = review.missingCurrency ? "" : tx.originalCurrency ?? "";
  const initialBalanceCurrency = review.missingBalanceCurrency ? "" : tx.balanceCurrency ?? "";
  const [currency, setCurrency] = useState<Currency | "">(initialCurrency);
  const [amount, setAmount] = useState(() => {
    if (review.ambiguousAmount) return "";
    return initialCurrency ? formatMoney(tx.amount, locale, initialCurrency) : formatAmountInput(String(tx.amount), locale, 0);
  });
  const [balance, setBalance] = useState(() => {
    if (tx.balance === null) return "";
    return initialBalanceCurrency ? formatMoney(tx.balance, locale, initialBalanceCurrency) : formatAmountInput(String(tx.balance), locale, 0);
  });
  const [balanceCurrency, setBalanceCurrency] = useState<Currency | "">(initialBalanceCurrency);
  const [excluded, setExcluded] = useState(false);
  const [kind, setKind] = useState<TxKind | "">(review.missingKind ? "" : tx.kind);
  const [bank, setBank] = useState(() => localizeDigits(tx.bank, locale));
  const [accountId, setAccountId] = useState(tx.accountId ?? "");
  const bankAlreadyListed = bankBalanceExists(transactions, bank);
  const [accountName, setAccountName] = useState("");
  const [fromAccount, setFromAccount] = useState("");
  const [toAccount, setToAccount] = useState("");
  const savingRef = useRef(false);
  const smart = t.smartSms;
  const definition = findBank(bank);
  const icon = definition && bankIcon(definition);
  const knownAccounts = accounts.map((account) => ({ id: account.id, label: localizeDigits(account.name, locale) }));
  const currentAmount = parseValue(amount, currency, false);
  const toman = currency === "IRR" && currentAmount !== null ? convertMoney(currentAmount, "IRR", "IRT") : null;
  const [title, setTitle] = useState(() => localizeDigits(tx.title || (review.balanceOnly ? copy.balanceOnly : ""), locale));
  const [note, setNote] = useState(() => localizeDigits(tx.note, locale));
  const [category, setCategory] = useState<CategoryId>(tx.category);
  const [separate, setSeparate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const recentTitles = useMemo(() => {
    if (!kind || review.balanceOnly) return [];
    const seen = new Set<string>();
    const result: { title: string; category: CategoryId }[] = [];
    for (const item of [...transactions].sort((a, b) => b.at - a.at)) {
      const key = item.title.trim();
      if (!key || item.kind !== kind || item.smsBalanceOnly || seen.has(key)) continue;
      seen.add(key);
      result.push({ title: key, category: item.category });
      if (result.length === 6) break;
    }
    return result;
  }, [kind, review.balanceOnly, transactions]);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const at = parseLocalTimestamp(date, time, locale);
    const value = review.balanceOnly ? 0 : parseValue(amount, currency, false);
    const balanceValue = balance.trim() ? parseValue(balance, balanceCurrency, true) : null;
    if (!kind) return setError(copy.kindRequired);
    if (value === null || (!review.balanceOnly && !currency)) return setError(copy.amountRequired);
    if ((balance.trim() || review.balanceOnly) && (balanceValue === null || !balanceCurrency)) return setError(copy.balanceRequired);
    if (at === null) return setError(copy.dateRequired);
    const unit = balanceCurrency || currency;
    const creating = accountId === "new-account";
    const selected = accounts.find((account) => account.id === accountId);
    if (review.balanceOnly && !accountId && !bank.trim()) return setError(smart.bankRequired);
    if (creating && (!accountName.trim() || !unit)) return setError(smart.accountRequired);
    if (selected && balanceValue !== null && unit !== selected.currency &&
        !(unit && isIranianCurrency(unit) && isIranianCurrency(selected.currency))) return setError(smart.accountCurrencyMismatch);
    const from = resolveAccountInput(fromAccount, accounts);
    const to = resolveAccountInput(toAccount, accounts);
    if (kind === "transfer" && !review.balanceOnly) {
      if (!from || !to || normalizeSearchText(from) === normalizeSearchText(to)) return setError(smart.transferAccounts);
      if (currency && accounts.some((account) => [from, to].includes(account.id) && account.currency !== currency &&
        !(isIranianCurrency(currency) && isIranianCurrency(account.currency)))) return setError(smart.accountCurrencyMismatch);
    }
    if (!title.trim()) return setError(t.form.titleError);
    if (review.potentialDuplicate && !separate) return setError(copy.duplicateRequired);
    setError(null);
    savingRef.current = true;
    setSaving(true);
    const account: Account | undefined = creating && unit ? {
      id: newId(), bank: bank.trim(), name: accountName.trim(), currency: unit,
      identifier: review.accountAmbiguous ? undefined : tx.smsAccountSuffix,
    } : undefined;
    try {
      await confirmSms({
        ...tx,
        at: date === statedDay && time === review.clock && tx.smsAt !== undefined ? tx.smsAt : at,
        kind,
        excludeFromSpendingPlan: kind === "expense" && excluded ? true : undefined,
        amount: value,
        originalCurrency: currency || balanceCurrency || settings.currency,
        balance: balanceValue,
        balanceCurrency: balanceValue === null ? undefined : balanceCurrency || undefined,
        accountId: account?.id ?? selected?.id,
        bank: bank.trim(),
        fromAccount: kind === "transfer" && !review.balanceOnly ? from : undefined,
        toAccount: kind === "transfer" && !review.balanceOnly ? to : undefined,
        title: title.trim(),
        note: note.trim(),
        category: review.balanceOnly ? "other" : category,
      }, account);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Sheet title={copy.title} description={copy.body} onClose={() => !saving && rejectSms()}>
      <form className="flex flex-col gap-5" onSubmit={accept}>
        {definition && (
          <div className="flex items-center gap-3 rounded-2xl bg-sunken p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-ink">
              {icon ? (
                <DeferredImage
                  src={`/landing/banks/${icon}.svg`}
                  className="size-6"
                  imgClassName="size-6 object-contain"
                  fallback={<Bank size={20} weight="duotone" aria-hidden />}
                />
              ) : <Bank size={20} weight="duotone" aria-hidden />}
            </span>
            <span className="text-sm font-bold">{definition[locale]}</span>
            {toman !== null && <span className="ms-auto text-sm font-semibold text-brand-ink"><Money value={toman} currency="IRT" /></span>}
          </div>
        )}
        {old && (
          <p className="flex items-start gap-2 rounded-2xl bg-sunken p-3 text-sm font-medium">
            <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-warning" aria-hidden />
            {copy.notToday(formatDayLong(dayKey(new Date(tx.at)), locale))}
          </p>
        )}
        {review.confidence === "partial" && <p className="rounded-2xl bg-sunken p-3 text-sm text-muted">{smart.partial}</p>}
        {review.ambiguousBalance && <p className="text-sm text-brand-ink">{smart.ambiguousBalance}</p>}
        {review.availableBalance !== null && review.availableBalanceCurrency && (
          <div className="flex flex-wrap justify-between gap-2 text-sm text-muted">
            <p>{smart.available} <Money value={review.availableBalance} currency={review.availableBalanceCurrency} /></p>
            {(parseValue(balance, review.availableBalanceCurrency, true) !== review.availableBalance || review.availableBalanceCurrency !== balanceCurrency) && (
              <button type="button" className="font-semibold text-brand-ink underline underline-offset-2" onClick={() => {
                const available = review.availableBalance;
                const unit = review.availableBalanceCurrency;
                if (available === null || !unit) return;
                setBalance(formatMoney(available, locale, unit));
                setBalanceCurrency(unit);
              }}>{smart.useAvailable}</button>
            )}
          </div>
        )}
        {review.potentialDuplicate && (
          <label className="flex items-start gap-3 rounded-2xl bg-brand-soft p-3 text-sm font-medium text-brand-ink">
            <input type="checkbox" checked={separate} onChange={(event) => setSeparate(event.target.checked)} className="mt-1 accent-brand" />
            {copy.potentialDuplicate}
          </label>
        )}

        {review.balanceOnly ? <p className="text-sm font-semibold">{copy.balanceOnly}</p> : (
          <>
            <label className="grid gap-1.5 text-sm font-semibold">
              {t.form.kind}
              <FieldSelect value={kind} onChange={(event) => setKind(event.target.value as TxKind | "")}>
                <option value="">{copy.choose}</option>
                <option value="expense">{t.form.expense}</option>
                <option value="income">{t.form.income}</option>
                <option value="transfer">{t.form.transfer}</option>
              </FieldSelect>
            </label>
            {kind === "transfer" && (
              <div className="grid gap-2">
                <p className="text-sm text-muted">{t.form.transferHint}</p>
                <AccountField id={`${ids}-from`} label={t.form.fromAccount} value={fromAccount} onChange={setFromAccount} suggestions={knownAccounts} />
                <AccountField id={`${ids}-to`} label={t.form.toAccount} value={toAccount} onChange={setToAccount} suggestions={knownAccounts} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-sm font-semibold">
                {t.form.amount}
                <input value={amount} onChange={(event) => setAmount(currency ? formatMoneyInput(event.target.value, locale, currency) : formatAmountInput(event.target.value, locale, 0))} inputMode={!currency || isIntegerCurrency(currency) ? "numeric" : "decimal"} dir="ltr" className={inputClass} />
              </label>
              <label className="grid gap-1.5 text-sm font-semibold">
                {t.settings.currency}
                <FieldSelect value={currency} onChange={(event) => setCurrency(event.target.value as Currency | "")}>
                  <option value="">{copy.choose}</option>
                  {currencies.map((unit) => <option value={unit} key={unit}>{t.currencies[unit]}</option>)}
                </FieldSelect>
              </label>
            </div>
          </>
        )}
        {kind === "expense" && <SpendingExclusion checked={excluded} onChange={setExcluded} />}
        {review.missingDate && review.writtenDate && <p className="text-sm text-muted">{smart.dateAsWritten} <bdi>{localizeDigits(review.writtenDate, locale)}</bdi></p>}
        <TransactionDateField id={`${ids}-date`} label={copy.date} value={date} locale={locale} onChange={setDate} />
        <div className="grid gap-3">
          <TransactionTimeField id={`${ids}-time`} label={t.form.when} value={time} locale={locale} onChange={setTime} />
          {(!date || !time) && (
            <button
              type="button"
              className="w-fit text-sm font-semibold text-brand-ink underline underline-offset-2"
              onClick={() => {
                const now = new Date();
                if (!date) setDate(formatDateInput(dayKey(now), locale));
                if (!time) setTime(formatTimeInput(now.getTime()));
              }}
            >
              {copy.useCurrent}
            </button>
          )}
        </div>
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.bank}
          <input value={bank} onChange={(event) => setBank(localizeDigits(event.target.value, locale))} maxLength={60} placeholder={copy.bankUnknown} className={inputClass} />
        </label>
        {tx.smsAccountSuffix && <p className="text-sm text-muted">{copy.accountEnding} <bdi>{localizeDigits(tx.smsAccountSuffix, locale)}</bdi></p>}
        {review.cardSuffix && review.cardSuffix !== tx.smsAccountSuffix && (
          <p className="text-sm text-muted">{smart.cardEnding} <bdi>{localizeDigits(review.cardSuffix, locale)}</bdi></p>
        )}
        {review.accountAmbiguous && <p className="text-sm text-brand-ink">{smart.accountConflict}</p>}
        {(accounts.length > 0 || tx.balance !== null || balance.length > 0) && (
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.form.account}
            <FieldSelect value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">{copy.choose}</option>
              {accounts.map((account) => <option value={account.id} key={account.id}>{localizeDigits(account.name, locale)}</option>)}
              <option value="new-account">{smart.newAccount}</option>
            </FieldSelect>
          </label>
        )}
        {accountId === "new-account" && (
          <label className="grid gap-1.5 text-sm font-semibold">
            {smart.accountName}
            <input value={accountName} onChange={(event) => setAccountName(localizeDigits(event.target.value, locale))} maxLength={60} className={inputClass} />
          </label>
        )}
        {!!balance.trim() && !accountId && (
          <p className="text-sm text-muted">
            {bank.trim() ? (bankAlreadyListed ? smart.bankBalanceUpdate : smart.bankBalanceNew) : smart.bankRequired}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.form.balance}
            <input value={balance} onChange={(event) => setBalance(balanceCurrency ? formatMoneyInput(event.target.value, locale, balanceCurrency) : formatAmountInput(event.target.value, locale, 0))} placeholder="—" inputMode={!balanceCurrency || isIntegerCurrency(balanceCurrency) ? "numeric" : "decimal"} dir="ltr" className={inputClass} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            {copy.balanceCurrency}
            <FieldSelect value={balanceCurrency} onChange={(event) => setBalanceCurrency(event.target.value as Currency | "")}>
              <option value="">{copy.choose}</option>
              {currencies.map((unit) => <option value={unit} key={unit}>{t.currencies[unit]}</option>)}
            </FieldSelect>
          </label>
        </div>
        <div className="grid gap-1.5 text-sm">
          <label htmlFor={`${ids}-title`} className="font-semibold">{t.form.titleLabel}</label>
          <input id={`${ids}-title`} value={title} onChange={(event) => setTitle(localizeDigits(event.target.value, locale))} maxLength={60} className={inputClass} />
          {recentTitles.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pt-1" aria-label={t.form.recent}>
              {recentTitles.map((item) => (
                <button key={item.title} type="button" className={chipClass(title.trim() === localizeDigits(item.title, locale))} onClick={() => {
                  setTitle(localizeDigits(item.title, locale));
                  setCategory(item.category);
                }}>
                  {localizeDigits(item.title, locale)}
                </button>
              ))}
            </div>
          )}
        </div>
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.noteLabel}
          <textarea value={note} onChange={(event) => setNote(localizeDigits(event.target.value, locale))} rows={2} maxLength={160} className={`${inputClass} resize-none leading-relaxed`} />
        </label>
        {!review.balanceOnly && <CategoryPicker value={category} onChange={setCategory} />}
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={saving} onClick={rejectSms} className={dangerButton}>
            <X size={18} weight="bold" aria-hidden />
            {copy.reject}
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            <Check size={18} weight="bold" aria-hidden />
            {copy.accept}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
