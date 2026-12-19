"use client";

import { categoryLabel } from "@/lib/categories";
import { formatDateInput } from "@/lib/date-input";
import { dayKey, formatTime } from "@/lib/dates";
import { v2 } from "@/lib/v2-copy";
import { AppLink } from "./app-link";
import { Money } from "./money";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

export function TransactionDetailView({ id }: { id: string }) {
  const { t, settings, transactions, accounts, tags, openSheet, deleteTransaction, saveTransaction } = useStore();
  const words = v2[settings.locale];
  const tx = transactions.find((item) => item.id === id);
  if (!tx) return <p className="p-5">{words.notFoundTx}</p>;
  const account = accounts.find((item) => item.id === tx.accountId);
  const kindLabel = tx.kind === "income" ? t.form.income : tx.kind === "transfer" ? t.form.transfer : t.form.expense;

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <AppLink href="/app/transactions" className="text-sm font-semibold text-brand">{words.allTx}</AppLink>
      <h1 className="text-2xl font-bold">{tx.title || words.details}</h1>
      <Money value={tx.amount} currency={tx.originalCurrency} className="text-2xl font-bold" />
      <dl className="grid gap-2 text-sm">
        <div><dt className="text-muted">{t.form.kind}</dt><dd>{kindLabel}</dd></div>
        <div><dt className="text-muted">{words.accounts}</dt><dd>{account?.name ?? tx.bank ?? "—"}</dd></div>
        <div><dt className="text-muted">{settings.locale === "fa" ? "دسته" : "Category"}</dt><dd>{categoryLabel(tx.category, t.categories, settings.customCategories)}</dd></div>
        <div><dt className="text-muted">{settings.locale === "fa" ? "تاریخ" : "Date"}</dt><dd>{formatDateInput(dayKey(new Date(tx.at)), settings.locale)} {formatTime(tx.at, settings.locale)}</dd></div>
        {tx.note && <div><dt className="text-muted">{words.notes}</dt><dd>{tx.note}</dd></div>}
        {tx.tags?.length ? <div><dt className="text-muted">{words.tags}</dt><dd>{tx.tags.map((tagId) => tags.find((tag) => tag.id === tagId)?.name ?? tagId).join("، ")}</dd></div> : null}
        {tx.kind === "transfer" && <div><dt className="text-muted">{words.transfer}</dt><dd>{accounts.find((item) => item.id === tx.fromAccount)?.name ?? tx.fromAccount} → {accounts.find((item) => item.id === tx.toAccount)?.name ?? tx.toAccount}</dd></div>}
      </dl>
      {tx.splits?.length ? (
        <section>
          <h2 className="mb-2 font-bold">{words.splits}</h2>
          {tx.splits.map((split) => (
            <p key={`${split.category}-${split.amount}`} className="flex justify-between text-sm"><span>{categoryLabel(split.category, t.categories, settings.customCategories)}</span><Money value={split.amount} currency={tx.originalCurrency} /></p>
          ))}
        </section>
      ) : null}
      <button type="button" className={primaryButton} onClick={() => openSheet({ type: "tx", id: tx.id })}>{words.edit}</button>
      <button type="button" className={secondaryButton} onClick={() => {
        const now = stampNow();
        void saveTransaction({ ...tx, id: `${tx.id}_copy_${now.toString(36)}`, smsFingerprint: undefined, transferId: undefined, transferFee: undefined, createdAt: now, updatedAt: undefined });
      }}>{words.duplicate}</button>
      <button type="button" className={secondaryButton} onClick={() => { if (confirm(words.confirmDelete)) void deleteTransaction(tx.id, tx.updatedAt ?? null); }}>{words.delete}</button>
    </div>
  );
}
