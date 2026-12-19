"use client";

import { ArrowLeft, ArrowRight, DownloadSimple, MagnifyingGlass, SlidersHorizontal } from "@phosphor-icons/react";
import { useDeferredValue, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { downloadExport, transactionCsv } from "@/lib/backup";
import { allCategoryIds, categoryLabel } from "@/lib/categories";
import { formatDateInput, parseDateInput } from "@/lib/date-input";
import { dayKey, formatDayLong } from "@/lib/dates";
import { minorToMoney, moneyToMinor, summarizeTransactions } from "@/lib/finance";
import { formatNumber, parseAmountInput } from "@/lib/format";
import { dictionaries } from "@/lib/i18n";
import {
  indexTransactions, queryTransactions, TRANSACTION_CURRENCIES,
  type TransactionFilters, type TransactionSort,
} from "@/lib/transaction-query";
import type { Currency } from "@/lib/types";
import { AppLink } from "./app-link";
import { v2 } from "@/lib/v2-copy";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { TransactionRow } from "./transaction-row";
import { inputClass, primaryButton, secondaryButton } from "./ui";

const PAGE_SIZE = 50;
const sortValues: TransactionSort[] = ["newest", "oldest", "highest", "lowest"];

type FilterDraft = {
  from: string;
  through: string;
  minimum: string;
  maximum: string;
  currency: Currency;
  kind: NonNullable<TransactionFilters["kind"]> | "";
  category: string;
  bank: string;
  account: string;
  source: NonNullable<TransactionFilters["source"]> | "";
  classification: NonNullable<TransactionFilters["classification"]> | "";
  tag: string;
};

const emptyDraft = (currency: Currency): FilterDraft => ({
  currency, from: "", through: "", minimum: "", maximum: "", kind: "",
  category: "", bank: "", account: "", source: "", classification: "", tag: "",
});

const copy = {
  fa: {
    title: "تراکنش‌ها", search: "جست‌وجوی تراکنش‌ها", placeholder: "عنوان، دسته، حساب یا مبلغ", filters: "فیلترها",
    from: "از تاریخ", through: "تا تاریخ", minimum: "کمترین مبلغ", maximum: "بیشترین مبلغ", unit: "واحد فیلتر مبلغ",
    source: "منبع ثبت", manual: "دستی", sms: "پیامک", legacy: "قدیمی یا نامشخص", balance: "گزارش موجودی",
    classification: "نوع هزینه", necessary: "ضروری", unnecessary: "غیرضروری", any: "همه", apply: "اعمال فیلترها",
    clear: "پاک کردن همه", sort: "مرتب‌سازی", newest: "جدیدترین", oldest: "قدیمی‌ترین", highest: "بیشترین مبلغ", lowest: "کمترین مبلغ",
    group: "مبالغ به تفکیک ارز مرتب شده‌اند.", count: "تراکنش", empty: "تراکنشی پیدا نشد.", emptyLedger: "هنوز تراکنشی ثبت نشده است.",
    emptyHint: "جست‌وجو یا فیلترها را تغییر دهید.", invalidDate: "تاریخ معتبری وارد کنید.", dateOrder: "تاریخ پایان باید بعد از تاریخ شروع یا برابر آن باشد.",
    invalidAmount: "مبلغ معتبری برای این واحد وارد کنید.", amountOrder: "بیشترین مبلغ باید از کمترین مبلغ کمتر نباشد.",
    previous: "صفحه قبل", next: "صفحه بعد", export: "خروجی CSV نتایج", exportError: "ساخت فایل خروجی ممکن نشد.",
    home: "بازگشت به امروز", range: "از", totals: "جمع نتایج", active: "فیلترهای فعال",
  },
  en: {
    title: "Transactions", search: "Search transactions", placeholder: "Title, category, account, or amount", filters: "Filters",
    from: "From date", through: "Through date", minimum: "Minimum amount", maximum: "Maximum amount", unit: "Amount filter currency",
    source: "Source", manual: "Manual", sms: "SMS", legacy: "Legacy or unknown", balance: "Balance statement",
    classification: "Expense classification", necessary: "Necessary", unnecessary: "Unnecessary", any: "All", apply: "Apply filters",
    clear: "Clear all", sort: "Sort by", newest: "Newest first", oldest: "Oldest first", highest: "Highest amount", lowest: "Lowest amount",
    group: "Amounts are sorted within each currency.", count: "transactions", empty: "No matching transactions.", emptyLedger: "No transactions yet.",
    emptyHint: "Change your search or filters.", invalidDate: "Enter a valid date.", dateOrder: "The end date must be on or after the start date.",
    invalidAmount: "Enter a valid amount for this currency.", amountOrder: "The maximum must be greater than or equal to the minimum.",
    previous: "Previous page", next: "Next page", export: "Export results as CSV", exportError: "The export file could not be created.",
    home: "Back to today", range: "of", totals: "Result totals", active: "Active filters",
  },
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold"><span>{label}</span>{children}</label>;
}

export function TransactionSearchView() {
  const { settings, t, transactions, accounts, tags, notify, saveTransactions, deleteTransactions } = useStore();
  const planner = v2[settings.locale];
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkAccount, setBulkAccount] = useState("");
  const [bulkTag, setBulkTag] = useState("");
  const { locale, currency } = settings;
  const words = copy[locale];
  const Back = locale === "fa" ? ArrowRight : ArrowLeft;
  const ids = useId();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [draft, setDraft] = useState(() => emptyDraft(currency));
  const [active, setActive] = useState<TransactionFilters>({});
  const [sort, setSort] = useState<TransactionSort>("newest");
  const [errors, setErrors] = useState<Partial<Record<"from" | "through" | "minimum" | "maximum", string>>>({});
  const [page, setPage] = useState(0);

  const index = useMemo(() => indexTransactions(transactions, settings, accounts, dictionaries), [transactions, settings, accounts]);
  const results = useMemo(() => queryTransactions(index.entries, { ...active, query: deferredQuery, sort }), [index, active, deferredQuery, sort]);
  const totals = useMemo(() => summarizeTransactions(results, currency), [results, currency]);
  const lastPage = Math.max(0, Math.ceil(results.length / PAGE_SIZE) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, results.length);
  const visible = results.slice(start, end);
  const types = { expense: t.form.expense, income: t.form.income, transfer: t.form.transfer, balance: words.balance };
  const classifications = { necessary: words.necessary, unnecessary: words.unnecessary };
  const sources = { manual: words.manual, sms: words.sms, legacy: words.legacy };
  const categoryName = (id: string) => categoryLabel(id, t.categories, settings.customCategories);
  const amountLabel = (label: string, minor: number | undefined) => {
    if (minor === undefined || !active.currency) return "";
    return `${label} ${formatNumber(minorToMoney(minor, active.currency), locale)} ${t.currencies[active.currency]}`;
  };
  const indicators = [
    active.from && `${words.from} ${formatDateInput(active.from, locale)}`,
    active.through && `${words.through} ${formatDateInput(active.through, locale)}`,
    amountLabel(words.minimum, active.minimum), amountLabel(words.maximum, active.maximum),
    active.kind && types[active.kind], active.category && categoryName(active.category),
    active.bank && (index.banks.find((option) => option.key === active.bank)?.label ?? active.bank),
    active.account && (index.accounts.find((option) => option.key === active.account)?.label ?? active.account.split(":").at(-1)),
    active.source && sources[active.source], active.classification && classifications[active.classification],
    active.tag && (tags.find((tag) => tag.id === active.tag)?.name ?? active.tag),
  ].filter(Boolean);

  function change<K extends keyof FilterDraft>(key: K, value: FilterDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    if (key === "from" || key === "through") setErrors((current) => ({ ...current, from: undefined, through: undefined }));
    if (key === "minimum" || key === "maximum" || key === "currency") setErrors((current) => ({ ...current, minimum: undefined, maximum: undefined }));
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const from = parseDateInput(draft.from, locale);
    const through = parseDateInput(draft.through, locale);
    const minAmount = parseAmountInput(draft.minimum, draft.currency);
    const maxAmount = parseAmountInput(draft.maximum, draft.currency);
    const minimum = minAmount === null ? null : moneyToMinor(minAmount, draft.currency);
    const maximum = maxAmount === null ? null : moneyToMinor(maxAmount, draft.currency);
    const invalid = {
      from: draft.from.trim() && !from ? words.invalidDate : undefined,
      through: draft.through.trim() && !through ? words.invalidDate : from && through && from > through ? words.dateOrder : undefined,
      minimum: draft.minimum.trim() && minimum === null ? words.invalidAmount : undefined,
      maximum: draft.maximum.trim() && maximum === null ? words.invalidAmount : minimum !== null && maximum !== null && minimum > maximum ? words.amountOrder : undefined,
    };
    setErrors(invalid);
    if (Object.values(invalid).some(Boolean)) {
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setActive({
      from: from ?? undefined, through: through ?? undefined, currency: draft.currency,
      minimum: minimum ?? undefined, maximum: maximum ?? undefined,
      kind: draft.kind || undefined, category: draft.category || undefined, bank: draft.bank || undefined,
      account: draft.account || undefined, source: draft.source || undefined, classification: draft.classification || undefined,
      tag: draft.tag || undefined,
    });
    setPage(0);
    const details = form.closest("details");
    if (details) {
      details.open = false;
      details.querySelector("summary")?.focus();
    }
  }

  function clear() {
    setDraft(emptyDraft(currency));
    setActive({});
    setPage(0);
    setQuery("");
    setErrors({});
  }

  function exportResults() {
    try {
      downloadExport("dakhl-transactions.csv", transactionCsv(results, settings, accounts), "text/csv;charset=utf-8");
    } catch {
      notify(words.exportError, "error");
    }
  }

  return (
    <div className="flex flex-col gap-5 px-5 pt-5">
      <header className="flex items-center gap-2">
        <AppLink href="/app" aria-label={words.home} className="-ms-2 flex size-10 items-center justify-center rounded-full text-muted hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand">
          <Back size={20} aria-hidden />
        </AppLink>
        <h1 className="text-xl font-bold tracking-tight">{words.title}</h1>
      </header>

      <div role="search" className="flex flex-col gap-2">
        <label htmlFor={`${ids}-query`} className="text-sm font-semibold">{words.search}</label>
        <div className="relative">
          <MagnifyingGlass size={19} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id={`${ids}-query`} type="search" placeholder={words.placeholder} value={query} autoComplete="off" maxLength={160} className={`${inputClass} ps-11`} onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
        </div>
      </div>

      <details className="rounded-2xl border border-line bg-surface">
        <summary className="cursor-pointer rounded-2xl px-4 py-3 font-semibold focus-visible:ring-2 focus-visible:ring-brand">
          <span className="ms-1 inline-flex items-center gap-2"><SlidersHorizontal size={18} aria-hidden />{words.filters}{indicators.length > 0 && ` (${formatNumber(indicators.length, locale)})`}</span>
        </summary>
        <form className="flex flex-col gap-4 border-t border-line p-4" onSubmit={apply}>
          <TransactionDateField id={`${ids}-from`} label={words.from} value={draft.from} onChange={(value) => change("from", value)} locale={locale} error={errors.from} />
          <TransactionDateField id={`${ids}-through`} label={words.through} value={draft.through} onChange={(value) => change("through", value)} locale={locale} error={errors.through} />
          <Field label={words.unit}>
            <FieldSelect value={draft.currency} onChange={(event) => change("currency", event.target.value as Currency)}>
              {TRANSACTION_CURRENCIES.map((value) => <option key={value} value={value}>{t.currencies[value]}</option>)}
            </FieldSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {(["minimum", "maximum"] as const).map((field) => (
              <div key={field} className="min-w-0">
                <Field label={words[field]}>
                  <input value={draft[field]} onChange={(event) => change(field, event.target.value)} inputMode="decimal" dir="auto" className={inputClass} aria-invalid={!!errors[field]} aria-describedby={errors[field] ? `${ids}-${field}-error` : undefined} />
                </Field>
                {errors[field] && <p id={`${ids}-${field}-error`} className="mt-1 text-sm text-danger">{errors[field]}</p>}
              </div>
            ))}
          </div>
          <Field label={t.form.kind}>
            <FieldSelect value={draft.kind} onChange={(event) => change("kind", event.target.value as FilterDraft["kind"])}>
              <option value="">{words.any}</option>
              {Object.entries(types).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </FieldSelect>
          </Field>
          <Field label={t.form.category}>
            <FieldSelect value={draft.category} onChange={(event) => change("category", event.target.value)}>
              <option value="">{words.any}</option>
              {allCategoryIds(settings.customCategories).map((value) => <option key={value} value={value}>{categoryName(value)}</option>)}
            </FieldSelect>
          </Field>
          {(["bank", "account"] as const).map((field) => (
            <Field key={field} label={t.form[field]}>
              <FieldSelect value={draft[field]} onChange={(event) => change(field, event.target.value)}>
                <option value="">{words.any}</option>
                {(field === "bank" ? index.banks : index.accounts).map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </FieldSelect>
            </Field>
          ))}
          <Field label={words.source}>
            <FieldSelect value={draft.source} onChange={(event) => change("source", event.target.value as FilterDraft["source"])}>
              <option value="">{words.any}</option>
              {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FieldSelect>
          </Field>
          <Field label={words.classification}>
            <FieldSelect value={draft.classification} onChange={(event) => change("classification", event.target.value as FilterDraft["classification"])}>
              <option value="">{words.any}</option>
              {Object.entries(classifications).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </FieldSelect>
          </Field>
          <Field label={planner.tags}>
            <FieldSelect value={draft.tag} onChange={(event) => change("tag", event.target.value)}>
              <option value="">{words.any}</option>
              {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </FieldSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <button type="submit" className={`${primaryButton} px-2 text-sm`}>{words.apply}</button>
            <button type="button" className={`${secondaryButton} px-2 text-sm`} onClick={clear}>{words.clear}</button>
          </div>
        </form>
      </details>

      {(query || indicators.length > 0) && (
        <div className="flex flex-wrap items-center gap-2">
          <ul aria-label={words.active} className="contents">
            {indicators.map((label, index) => <li key={`${label}-${index}`} className="max-w-full break-words rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand-ink">{label}</li>)}
          </ul>
          <button type="button" className="min-h-9 rounded-full px-3 text-sm font-semibold text-brand-ink hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand" onClick={clear}>{words.clear}</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" onClick={() => { setSelecting((value) => !value); setSelected([]); }}>
          {planner.select}
        </button>
        {selecting && <span className="self-center text-sm text-muted">{selected.length} {planner.selected}</span>}
        {selecting && (
          <>
            <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" onClick={() => setSelected(results.map((tx) => tx.id))}>{planner.selectAll}</button>
            {selected.length > 0 && (
              <>
                <FieldSelect value={bulkCategory} onChange={(event) => setBulkCategory(event.target.value)} className="w-auto">
                  <option value="">{planner.bulkCategory}</option>
                  {allCategoryIds(settings.customCategories).filter((id) => id !== "transfer").map((id) => <option key={id} value={id}>{categoryName(id)}</option>)}
                </FieldSelect>
                <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" disabled={!bulkCategory} onClick={() => {
                  void saveTransactions(results.filter((tx) => selected.includes(tx.id) && tx.kind !== "transfer").map((tx) => ({ ...tx, category: bulkCategory, splits: undefined })));
                }}>{planner.bulkCategory}</button>
                <FieldSelect value={bulkAccount} onChange={(event) => setBulkAccount(event.target.value)} className="w-auto">
                  <option value="">{planner.bulkAccount}</option>
                  {accounts.filter((account) => !account.archived).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                </FieldSelect>
                <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" disabled={!bulkAccount} onClick={() => {
                  void saveTransactions(results.filter((tx) => selected.includes(tx.id) && tx.kind !== "transfer").map((tx) => ({ ...tx, accountId: bulkAccount })));
                }}>{planner.bulkAccount}</button>
                <FieldSelect value={bulkTag} onChange={(event) => setBulkTag(event.target.value)} className="w-auto">
                  <option value="">{planner.bulkTag}</option>
                  {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
                </FieldSelect>
                <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" disabled={!bulkTag} onClick={() => {
                  void saveTransactions(results.filter((tx) => selected.includes(tx.id)).map((tx) => ({ ...tx, tags: [...new Set([...(tx.tags ?? []), bulkTag])] })));
                }}>{planner.bulkTag}</button>
                <button type="button" className="min-h-11 rounded-full bg-sunken px-4 text-sm font-semibold" disabled={!bulkTag} onClick={() => {
                  void saveTransactions(results.filter((tx) => selected.includes(tx.id)).map((tx) => ({ ...tx, tags: (tx.tags ?? []).filter((id) => id !== bulkTag) })));
                }}>{planner.bulkRemoveTag}</button>
                <button type="button" className="min-h-11 rounded-full bg-danger/10 px-4 text-sm font-semibold text-danger" onClick={() => {
                  if (confirm(planner.confirmDelete)) void deleteTransactions(selected).then(() => setSelected([]));
                }}>{planner.bulkDelete}</button>
              </>
            )}
          </>
        )}
      </div>
      <Field label={words.sort}>
        <FieldSelect value={sort} onChange={(event) => { setSort(event.target.value as TransactionSort); setPage(0); }}>
          {sortValues.map((value) => <option key={value} value={value}>{words[value]}</option>)}
        </FieldSelect>
      </Field>
      <section className="flex flex-col gap-3" aria-label={words.totals} aria-busy={deferredQuery !== query}>
        <p aria-live="polite" className="text-sm font-semibold" data-testid="transactions-count">{formatNumber(results.length, locale)} {words.count}</p>
        {(sort === "highest" || sort === "lowest") && totals.length > 1 && <p className="text-xs text-muted">{words.group}</p>}
        {results.length > 0 && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
            {totals.map((total) => (
              <div key={total.currency} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {([[t.form.income, total.income], [t.form.expense, total.expenses], [t.form.transfer, total.transfers]] as const).map(([label, amount]) => (
                  <span key={label} className="inline-flex flex-wrap items-baseline gap-1 text-muted">{label} <Money value={amount} currency={total.currency} className="font-semibold text-ink" /></span>
                ))}
              </div>
            ))}
            <button type="button" onClick={exportResults} disabled={deferredQuery !== query} className="inline-flex min-h-9 items-center gap-2 self-start rounded-full px-2 text-sm font-semibold text-brand-ink hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50">
              <DownloadSimple size={17} aria-hidden />{words.export}
            </button>
          </div>
        )}
      </section>

      {visible.length > 0 ? (
        <ul className="divide-y divide-line">
          {visible.map((tx, index) => {
            const day = dayKey(new Date(tx.at));
            const previous = index > 0 ? dayKey(new Date(visible[index - 1].at)) : null;
            const grouped = (sort === "newest" || sort === "oldest") && day !== previous;
            return (
            <li key={tx.id} className="flex items-start gap-2">
              {selecting && (
                <input
                  type="checkbox"
                  className="mt-5 size-5 accent-brand"
                  checked={selected.includes(tx.id)}
                  onChange={(event) => setSelected((current) => event.target.checked ? [...current, tx.id] : current.filter((id) => id !== tx.id))}
                  aria-label={tx.title || tx.id}
                />
              )}
              <div className="min-w-0 flex-1">
                {grouped || sort === "highest" || sort === "lowest" ? <p className="pt-3 text-xs text-muted">{formatDayLong(day, locale)}</p> : null}
                <TransactionRow tx={tx} />
                <AppLink href={`/app/transactions/${tx.id}`} className="text-xs font-semibold text-brand">{planner.details}</AppLink>
              </div>
            </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-line p-5">
          <p className="font-semibold">{transactions.length ? words.empty : words.emptyLedger}</p>
          {transactions.length > 0 && <p className="mt-1 text-sm text-muted">{words.emptyHint}</p>}
        </div>
      )}
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 0} className="min-h-10 rounded-full bg-sunken px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40">{words.previous}</button>
          <span className="text-xs tabular-nums text-muted" aria-live="polite">{formatNumber(start + 1, locale)}–{formatNumber(end, locale)} {words.range} {formatNumber(results.length, locale)}</span>
          <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === lastPage} className="min-h-10 rounded-full bg-sunken px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40">{words.next}</button>
        </div>
      )}
    </div>
  );
}
