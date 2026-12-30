"use client";

import { Check, Warning, X } from "@phosphor-icons/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { formatDateInput, formatTimeInput, parseLocalTimestamp } from "@/lib/date-input";
import { dayKey, formatDayLong } from "@/lib/dates";
import { currencies } from "@/lib/finance";
import { formatAmountInput, formatMoney, formatMoneyInput, isIntegerCurrency, parseAmountInput, toLatinDigits, toPersianDigits } from "@/lib/format";
import type { ReceiptReview } from "@/lib/receipt";
import type { CategoryId, Currency, Locale, Transaction, TxKind } from "@/lib/types";
import { CategoryPicker } from "./category-picker";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
import { SpendingExclusion } from "./spending-exclusion";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { TransactionTimeField } from "./transaction-time-field";
import { dangerButton, inputClass, primaryButton } from "./ui";

function localizeDigits(text: string, locale: Locale) {
  const latin = toLatinDigits(text);
  return locale === "fa" ? toPersianDigits(latin) : latin;
}

export function ConfirmReceiptSheet({ tx, review, old }: { tx: Transaction; review: ReceiptReview; old?: boolean }) {
  const { t, settings, confirmReceipt, rejectReceipt } = useStore();
  const ids = useId();
  const locale = settings.locale;
  const copy = t.confirmReceipt;
  const statedDay = review.missingDate ? "" : formatDateInput(dayKey(new Date(tx.at)), locale);
  const [date, setDate] = useState(statedDay);
  const [time, setTime] = useState(review.missingTime ? "" : formatTimeInput(tx.at));
  const [currency, setCurrency] = useState<Currency | "">(review.missingCurrency ? "" : tx.originalCurrency ?? "");
  const [amount, setAmount] = useState(() => {
    if (review.missingAmount || !tx.originalCurrency) return "";
    return formatMoney(tx.amount, locale, tx.originalCurrency);
  });
  const [excluded, setExcluded] = useState(false);
  const [kind, setKind] = useState<TxKind>(tx.kind);
  const [bank, setBank] = useState(() => localizeDigits(tx.bank, locale));
  const [title, setTitle] = useState(() => localizeDigits(tx.title, locale));
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<CategoryId>(tx.category);
  const [separate, setSeparate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const at = parseLocalTimestamp(date, time, locale);
    const value = currency ? parseAmountInput(amount, currency) : null;
    if (value === null || !currency) return setError(copy.amountRequired);
    if (at === null) return setError(copy.dateRequired);
    if (!title.trim()) return setError(t.form.titleError);
    if (review.potentialDuplicate && !separate) return setError(copy.duplicateRequired);
    setError(null);
    savingRef.current = true;
    setSaving(true);
    try {
      await confirmReceipt({
        ...tx,
        at,
        kind,
        excludeFromSpendingPlan: kind === "expense" && excluded ? true : undefined,
        amount: value,
        originalCurrency: currency,
        bank: bank.trim(),
        title: title.trim(),
        note: note.trim(),
        category,
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Sheet title={copy.title} description={copy.body} onClose={() => !saving && rejectReceipt()}>
      <form className="flex flex-col gap-5" onSubmit={accept}>
        {old && (
          <p className="flex items-start gap-2 rounded-2xl bg-sunken p-3 text-sm font-medium">
            <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-warning" aria-hidden />
            {copy.notToday(formatDayLong(dayKey(new Date(tx.at)), locale))}
          </p>
        )}
        {(review.missingAmount || review.missingDate || review.missingCurrency || review.ambiguousAmount) && (
          <p className="rounded-2xl bg-sunken p-3 text-sm text-muted">{copy.reviewMissing}</p>
        )}
        {review.potentialDuplicate && (
          <label className="flex items-start gap-3 rounded-2xl bg-brand-soft p-3 text-sm font-medium text-brand-ink">
            <input type="checkbox" checked={separate} onChange={(event) => setSeparate(event.target.checked)} className="mt-1 accent-brand" />
            {copy.potentialDuplicate}
          </label>
        )}
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.kind}
          <FieldSelect value={kind} onChange={(event) => setKind(event.target.value as TxKind)}>
            <option value="expense">{t.form.expense}</option>
            <option value="income">{t.form.income}</option>
            <option value="transfer">{t.form.transfer}</option>
          </FieldSelect>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.form.amount}
            <input value={amount} onChange={(event) => setAmount(currency ? formatMoneyInput(event.target.value, locale, currency) : formatAmountInput(event.target.value, locale, 0))} inputMode={!currency || isIntegerCurrency(currency) ? "numeric" : "decimal"} dir="ltr" className={inputClass} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.settings.currency}
            <FieldSelect value={currency} onChange={(event) => setCurrency(event.target.value as Currency | "")}>
              <option value="">{t.confirmSms.choose}</option>
              {currencies.map((unit) => <option value={unit} key={unit}>{t.currencies[unit]}</option>)}
            </FieldSelect>
          </label>
        </div>
        {kind === "expense" && <SpendingExclusion checked={excluded} onChange={setExcluded} />}
        <TransactionDateField id={`${ids}-date`} label={copy.date} value={date} locale={locale} onChange={setDate} />
        <TransactionTimeField id={`${ids}-time`} label={t.form.when} value={time} locale={locale} onChange={setTime} />
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.bank}
          <input value={bank} onChange={(event) => setBank(localizeDigits(event.target.value, locale))} maxLength={60} className={inputClass} />
        </label>
        {review.cardSuffix && <p className="text-sm text-muted">{copy.cardEnding} <bdi>{localizeDigits(review.cardSuffix, locale)}</bdi></p>}
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.titleLabel}
          <input value={title} onChange={(event) => setTitle(localizeDigits(event.target.value, locale))} maxLength={60} className={inputClass} />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          {t.form.noteLabel}
          <textarea value={note} onChange={(event) => setNote(localizeDigits(event.target.value, locale))} rows={2} maxLength={160} className={`${inputClass} resize-none leading-relaxed`} />
        </label>
        <CategoryPicker value={category} onChange={setCategory} />
        {review.items.length > 0 && (
          <div className="rounded-2xl bg-sunken p-3 text-sm">
            <p className="font-semibold">{copy.items}</p>
            <ul className="mt-2 flex flex-col gap-1 text-muted">
              {review.items.map((item) => (
                <li key={`${item.title}-${item.amount}`} className="flex justify-between gap-3">
                  <span>{localizeDigits(item.title, locale)}</span>
                  <span dir="ltr">{formatMoney(item.amount, locale, currency || tx.originalCurrency || "IRT")}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {review.lines.length > 0 && (
          <details className="rounded-2xl bg-sunken p-3 text-sm text-muted">
            <summary className="cursor-pointer font-semibold text-ink">{copy.ocrLines}</summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans">{review.lines.join("\n")}</pre>
          </details>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={saving} onClick={rejectReceipt} className={dangerButton}>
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
