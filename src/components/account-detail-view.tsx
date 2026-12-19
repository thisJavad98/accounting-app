"use client";

import { useMemo, useState } from "react";
import { formatDayNumber, monthDays, todayKey } from "@/lib/dates";
import { parseAmountInput } from "@/lib/format";
import { accountBalance, balanceHistory, openingFromActual, reconcileAdjustment } from "@/lib/ledger";
import { summarizeTransactions } from "@/lib/finance";
import { dayKey } from "@/lib/dates";
import type { AccountType } from "@/lib/types";
import { v2 } from "@/lib/v2-copy";
import { AppLink } from "./app-link";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { useStore } from "./store";
import { TransactionRow } from "./transaction-row";
import { inputClass, primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

export function AccountDetailView({ id }: { id: string }) {
  const { settings, accounts, transactions, adjustments, saveAccount, saveAdjustment } = useStore();
  const words = v2[settings.locale];
  const account = accounts.find((item) => item.id === id);
  const [actual, setActual] = useState("");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState<AccountType>(account?.type ?? "other");
  const [bank, setBank] = useState(account?.bank ?? "");
  const [notes, setNotes] = useState(account?.notes ?? "");
  const [maskedCard, setMaskedCard] = useState(account?.maskedCard ?? "");
  const [maskedAccount, setMaskedAccount] = useState(account?.maskedAccount ?? "");
  const [error, setError] = useState<string | null>(null);
  const history = useMemo(
    () => account ? transactions.filter((tx) => tx.accountId === id || tx.fromAccount === id || tx.toAccount === id).sort((a, b) => b.at - a.at) : [],
    [account, transactions, id],
  );
  if (!account) return <p className="p-5">{words.notFoundAccount}</p>;
  const balance = accountBalance(account, transactions, adjustments, accounts, settings.currency);
  const month = history.filter((tx) => monthDays(todayKey(), settings.locale).includes(dayKey(new Date(tx.at))));
  const summary = summarizeTransactions(month.filter((tx) => tx.accountId === id), settings.currency)[0];
  const series = balanceHistory(account, transactions, adjustments, accounts, monthDays(todayKey(), settings.locale).filter((day) => day <= todayKey()));
  const max = Math.max(1, ...series.map((point) => Math.abs(point.balance)));

  async function reconcile() {
    const value = parseAmountInput(actual, account!.currency);
    if (value === null) {
      setError(settings.locale === "fa" ? "مانده واقعی معتبر نیست." : "Enter a valid actual balance.");
      return;
    }
    if (!balance.openingKnown) {
      const opening = openingFromActual(account!, value, transactions, adjustments, accounts);
      if (!opening) return;
      await saveAccount({ ...account!, ...opening, updatedAt: stampNow() });
    } else {
      const adjustment = reconcileAdjustment(account!, value, transactions, adjustments, accounts);
      if (adjustment) await saveAdjustment(adjustment);
    }
    setActual("");
    setError(null);
  }

  async function saveEdit() {
    if (!name.trim()) return;
    await saveAccount({
      ...account!,
      name: name.trim(),
      type,
      bank: bank.trim(),
      notes: notes.trim(),
      maskedCard: maskedCard.trim() || undefined,
      maskedAccount: maskedAccount.trim() || undefined,
      identifier: (maskedAccount || maskedCard).replace(/\D/g, "").slice(-4) || account!.identifier,
      updatedAt: stampNow(),
    });
    setEditing(false);
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <AppLink href="/app/accounts" className="text-sm font-semibold text-brand">{words.accounts}</AppLink>
      <h1 className="text-2xl font-bold">{account.name}</h1>
      <Money value={balance.balance} currency={balance.currency} className="text-2xl font-bold" />
      {!balance.openingKnown && <p className="text-sm text-muted">{words.unknownOpening}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface p-3"><p className="text-xs text-muted">{words.income}</p><Money value={summary?.income ?? 0} /></div>
        <div className="rounded-2xl bg-surface p-3"><p className="text-xs text-muted">{words.expenses}</p><Money value={summary?.expenses ?? 0} /></div>
      </div>
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-3 font-bold">{words.historyChart}</h2>
        <div className="flex h-28 items-end gap-1" role="img" aria-label={words.historyChart}>
          {series.map((point) => (
            <div key={point.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="w-full rounded-t bg-brand" style={{ height: `${(Math.abs(point.balance) / max) * 100}%` }} />
              <span className="truncate text-[10px] text-faint">{formatDayNumber(point.day, settings.locale)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border border-line p-4">
        <h2 className="mb-2 font-bold">{words.reconcile}</h2>
        <input className={inputClass} value={actual} onChange={(event) => setActual(event.target.value)} placeholder={words.actual} inputMode="decimal" />
        {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{error}</p>}
        <button type="button" className={`${primaryButton} mt-3`} onClick={() => void reconcile()}>{words.reconcile}</button>
      </section>
      {editing ? (
        <form className="grid gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={(event) => { event.preventDefault(); void saveEdit(); }}>
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
          <FieldSelect value={type} onChange={(event) => setType(event.target.value as AccountType)}>
            <option value="bank">{words.bankAccount}</option>
            <option value="cash">{words.cashWallet}</option>
            <option value="digital">{words.digitalWallet}</option>
            <option value="other">{words.otherAccount}</option>
          </FieldSelect>
          <input className={inputClass} value={bank} onChange={(event) => setBank(event.target.value)} placeholder={words.bank} />
          <input className={inputClass} value={maskedCard} onChange={(event) => setMaskedCard(event.target.value)} placeholder={words.maskedCard} />
          <input className={inputClass} value={maskedAccount} onChange={(event) => setMaskedAccount(event.target.value)} placeholder={words.maskedAccount} />
          <input className={inputClass} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={words.notes} />
          <button className={primaryButton} type="submit">{words.save}</button>
          <button className={secondaryButton} type="button" onClick={() => setEditing(false)}>{words.cancel}</button>
        </form>
      ) : (
        <button type="button" className={secondaryButton} onClick={() => setEditing(true)}>{words.edit}</button>
      )}
      <button
        type="button"
        className={secondaryButton}
        onClick={() => void saveAccount({ ...account, archived: !account.archived, updatedAt: stampNow() })}
      >
        {account.archived ? words.restore : words.archive}
      </button>
      <section>
        <h2 className="mb-2 font-bold">{words.history}</h2>
        {history.map((tx) => <TransactionRow key={tx.id} tx={tx} />)}
      </section>
    </div>
  );
}
