"use client";

import { Check, Warning, X } from "@phosphor-icons/react";
import { useId, useMemo, useState, type FormEvent } from "react";
import { formatDateInput, formatTimeInput, parseLocalTimestamp } from "@/lib/date-input";
import { dayKey, formatDayLong } from "@/lib/dates";
import { currencies } from "@/lib/finance";
import { parseAmountInput } from "@/lib/format";
import type { SmsReview } from "@/lib/sms-intake";
import type { CategoryId, Currency, Transaction, TxKind } from "@/lib/types";
import { categoryLabel } from "@/lib/categories";
import { suggestCategory } from "@/lib/category-suggest";
import { v2 } from "@/lib/v2-copy";
import { CategoryPicker } from "./category-picker";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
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
  const { t, settings, transactions, accounts, categoryMemory, accountMappings, confirmSms, rejectSms, saveAccountMapping } = useStore();
  const words = v2[settings.locale];
  const ids = useId();
  const locale = settings.locale;
  const copy = t.confirmSms;
  const statedDay = review.missingDate ? "" : formatDateInput(dayKey(new Date(tx.at)), locale);
  const [date, setDate] = useState(statedDay);
  const [time, setTime] = useState(review.clock ?? "");
  const [currency, setCurrency] = useState<Currency | "">(review.missingCurrency ? "" : tx.originalCurrency ?? "");
  const [amount, setAmount] = useState(review.ambiguousAmount ? "" : String(tx.amount));
  const [balance, setBalance] = useState(tx.balance === null ? "" : String(tx.balance));
  const [balanceCurrency, setBalanceCurrency] = useState<Currency | "">(review.missingBalanceCurrency ? "" : tx.balanceCurrency ?? "");
  const [kind, setKind] = useState<TxKind | "">(review.missingKind ? "" : tx.kind);
  const [bank, setBank] = useState(tx.bank);
  const mappedAccount = tx.smsAccountSuffix
    ? accountMappings.find((row) => row.suffix === tx.smsAccountSuffix)?.accountId
      ?? accounts.find((account) => account.identifier?.endsWith(tx.smsAccountSuffix!) || account.maskedAccount?.endsWith(tx.smsAccountSuffix!) || account.maskedCard?.endsWith(tx.smsAccountSuffix!))?.id
    : undefined;
  const [accountId, setAccountId] = useState(tx.accountId ?? mappedAccount ?? "");
  const [title, setTitle] = useState(tx.title || (review.balanceOnly ? copy.balanceOnly : ""));
  const [note, setNote] = useState(tx.note);
  const suggestion = suggestCategory({
    title: tx.title, note: tx.note, kind: tx.kind, history: transactions, memory: categoryMemory, customs: settings.customCategories,
  });
  const [category, setCategory] = useState<CategoryId>(tx.category);
  const [suggested, setSuggested] = useState(suggestion?.category ?? null);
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
    if (saving) return;
    const at = parseLocalTimestamp(date, time, locale);
    const value = review.balanceOnly ? 0 : parseValue(amount, currency, false);
    const balanceValue = balance.trim() ? parseValue(balance, balanceCurrency, true) : null;
    if (!kind) return setError(copy.kindRequired);
    if (value === null || (!review.balanceOnly && !currency)) return setError(copy.amountRequired);
    if ((balance.trim() || review.balanceOnly) && (balanceValue === null || !balanceCurrency)) return setError(copy.balanceRequired);
    if (at === null) return setError(copy.dateRequired);
    if (!title.trim()) return setError(t.form.titleError);
    if (review.potentialDuplicate && !separate) return setError(copy.duplicateRequired);
    setError(null);
    setSaving(true);
    try {
      if (tx.smsAccountSuffix && accountId) {
        await saveAccountMapping({
          id: `map_${tx.smsAccountSuffix}_${bank.trim() || "bank"}`,
          suffix: tx.smsAccountSuffix,
          bank: bank.trim(),
          accountId,
          updatedAt: Date.now(),
        });
      }
      await confirmSms({
        ...tx,
        at: date === statedDay && time === review.clock && tx.smsAt !== undefined ? tx.smsAt : at,
        kind,
        amount: value,
        originalCurrency: currency || balanceCurrency || settings.currency,
        balance: balanceValue,
        balanceCurrency: balanceValue === null ? undefined : balanceCurrency || undefined,
        accountId: accountId || undefined,
        bank: bank.trim(),
        title: title.trim(),
        note: note.trim(),
        category: review.balanceOnly ? "other" : category,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet title={copy.title} description={copy.body} onClose={() => !saving && rejectSms()}>
      <form className="flex flex-col gap-5" onSubmit={accept}>
        {old && (
          <p className="flex items-start gap-2 rounded-2xl bg-sunken p-3 text-sm font-medium">
            <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-brand" aria-hidden />
            {copy.notToday(formatDayLong(dayKey(new Date(tx.at)), locale))}
          </p>
        )}
        {(review.missingDate || review.missingTime || review.missingCurrency || review.missingKind || review.ambiguousAmount) && (
          <p className="rounded-2xl bg-sunken p-3 text-sm text-muted">{copy.reviewMissing}</p>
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
            {kind === "transfer" && <p className="text-sm text-muted">{t.form.transferHint}</p>}
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-sm font-semibold">
                {t.form.amount}
                <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" dir="ltr" className={inputClass} />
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
          <input value={bank} onChange={(event) => setBank(event.target.value)} maxLength={60} placeholder={copy.bankUnknown} className={inputClass} />
        </label>
        {tx.smsAccountSuffix && <p className="text-sm text-muted">{copy.accountEnding} <bdi>{tx.smsAccountSuffix}</bdi></p>}
        {mappedAccount && !accountId && (
          <button type="button" className="text-sm font-semibold text-brand" onClick={() => setAccountId(mappedAccount)}>
            {words.useSuggestion}
          </button>
        )}
        {suggested && suggested !== category && (
          <div className="rounded-2xl bg-brand-soft p-3 text-sm">
            <p className="font-semibold">{words.suggestion}: {categoryLabel(suggested, t.categories, settings.customCategories)}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="font-semibold text-brand-ink" onClick={() => setCategory(suggested)}>{words.accept}</button>
              <button type="button" className="text-muted" onClick={() => setSuggested(null)}>{words.reject}</button>
            </div>
          </div>
        )}
        {accounts.length > 0 && (
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.form.account}
            <FieldSelect value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">{copy.choose}</option>
              {accounts.map((account) => <option value={account.id} key={account.id}>{account.name}</option>)}
            </FieldSelect>
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.form.balance}
            <input value={balance} onChange={(event) => setBalance(event.target.value)} placeholder="—" inputMode="decimal" dir="ltr" className={inputClass} />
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
          <input id={`${ids}-title`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={60} className={inputClass} />
          {recentTitles.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto pt-1" aria-label={t.form.recent}>
              {recentTitles.map((item) => (
                <button key={item.title} type="button" className={chipClass(title.trim() === item.title)} onClick={() => {
                  setTitle(item.title);
                  setCategory(item.category);
                }}>
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.noteLabel}
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={160} className={`${inputClass} resize-none leading-relaxed`} />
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
