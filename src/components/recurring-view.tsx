"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { canSettle, collectObligations, DEFAULT_REMINDER_DAYS, settleCommitment } from "@/lib/commitments";
import { dayKey, formatDayLong, todayKey } from "@/lib/dates";
import { formatDateInput, parseDateInput, startOfDay } from "@/lib/date-input";
import { canUsePlusFeature } from "@/lib/entitlements";
import { currencies, moneyToMinor } from "@/lib/finance";
import { newId, parseAmountInput, timestampNow } from "@/lib/format";
import type { Currency } from "@/lib/types";
import type { Commitment } from "@/lib/v2-types";
import { evaluateFunding } from "@/lib/funding";
import { confirmScheduledPayment, generateUpcoming, upcomingPayments } from "@/lib/recurring";
import { dueReminders, notifyDevice } from "@/lib/reminders";
import type { ChequeDirection, CommitmentInterval, CommitmentType, DebtKind, RecurringInterval, RecurringKind } from "@/lib/v2-types";
import { AppLink } from "./app-link";
import { FieldSelect } from "./field-select";
import { Money } from "./money";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { TransactionDateField } from "./transaction-date-field";
import { chipClass, inputClass, primaryButton, secondaryButton } from "./ui";

export function RecurringView() {
  const store = useStore();
  const {
    t, settings, entitlement, recurringRules, scheduledPayments, debts, commitments, transactions, accounts, holdings,
    saveRecurringRule, saveScheduledPayment, saveDebt, saveTransaction, saveCommitment, deleteCommitment,
  } = store;
  const plus = canUsePlusFeature("financialPlanning", entitlement);
  const locale = settings.locale;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [amountText, setAmountText] = useState("");
  const [currency, setCurrency] = useState<Currency>(settings.currency);
  const [type, setType] = useState<CommitmentType>("rent");
  const [dueText, setDueText] = useState(() => formatDateInput(todayKey(), locale));
  const [accountId, setAccountId] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [bank, setBank] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");
  const [chequeDirection, setChequeDirection] = useState<ChequeDirection>("outgoing");
  const [interval, setInterval] = useState<CommitmentInterval>("once");
  const [note, setNote] = useState("");
  const [reminders, setReminders] = useState<number[]>(DEFAULT_REMINDER_DAYS);
  const [linkId, setLinkId] = useState("");
  const [kind, setKind] = useState<RecurringKind>("expense");
  const [ruleInterval, setRuleInterval] = useState<RecurringInterval>("monthly");
  const [debtKind, setDebtKind] = useState<DebtKind>("debt");

  const obligations = useMemo(() => collectObligations({
    commitments, scheduledPayments, recurringRules, debts, horizonDays: 60,
  }), [commitments, scheduledPayments, recurringRules, debts]);
  const funding = useMemo(() => evaluateFunding({
    transactions, accounts, holdings, obligations, currency: settings.currency,
  }), [transactions, accounts, holdings, obligations, settings.currency]);
  const reminderList = useMemo(
    () => dueReminders({ commitments, funding, locale }),
    [commitments, funding, locale],
  );

  useEffect(() => {
    for (const reminder of reminderList) {
      void notifyDevice(reminder, locale);
    }
  }, [reminderList, locale]);

  const typeLabel: Record<CommitmentType, string> = {
    cheque: t.v2.cheque, rent: t.v2.rent, installment: t.v2.installment, bill: t.v2.bill,
    subscription: t.v2.subscription, debt: t.v2.debt, custom: t.v2.customPayment, other: t.v2.otherPayment,
  };

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setAmountText("");
    setCurrency(settings.currency);
    setNote("");
    setChequeNumber("");
    setCounterparty("");
    setBank("");
    setAccountId("");
    setLinkId("");
  }

  function loadCommitment(commitment: Commitment) {
    setEditingId(commitment.id);
    setTitle(commitment.title);
    setAmountText(String(commitment.amount));
    setCurrency(commitment.currency);
    setType(commitment.type);
    setDueText(formatDateInput(dayKey(new Date(commitment.dueAt)), locale));
    setAccountId(commitment.accountId ?? "");
    setCounterparty(commitment.counterparty ?? "");
    setBank(commitment.bank ?? "");
    setChequeNumber(commitment.chequeNumber ?? "");
    setChequeDirection(commitment.chequeDirection ?? "outgoing");
    setInterval(commitment.interval);
    setReminders(commitment.reminderDays);
    setNote(commitment.note ?? "");
  }

  async function createCommitment() {
    if (!plus && !editingId) return;
    const amount = parseAmountInput(amountText, currency);
    const minor = amount === null ? null : moneyToMinor(amount, currency);
    const dueDay = parseDateInput(dueText, locale);
    if (!title.trim() || amount === null || minor === null || minor <= 0 || !dueDay) return;
    const now = timestampNow();
    const existing = editingId ? commitments.find((item) => item.id === editingId) : undefined;
    await saveCommitment({
      id: existing?.id ?? newId(),
      title: title.trim(),
      type,
      amount,
      amountMinor: minor,
      currency,
      dueAt: startOfDay(dueDay) + 12 * 60 * 60 * 1000,
      accountId: accountId || undefined,
      counterparty: counterparty.trim() || undefined,
      bank: bank.trim() || undefined,
      chequeNumber: type === "cheque" ? chequeNumber.trim() || undefined : undefined,
      chequeDirection: type === "cheque" ? chequeDirection : undefined,
      interval,
      reminderDays: reminders,
      note: note.trim() || undefined,
      status: existing?.status ?? "pending",
      transactionId: existing?.transactionId,
      lastSettledDueAt: existing?.lastSettledDueAt,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    resetForm();
  }

  async function settle(id: string, createTx: boolean) {
    const commitment = commitments.find((item) => item.id === id);
    if (!commitment || !canSettle(commitment)) return;
    let txId = linkId;
    if (createTx || !txId) {
      txId = newId();
      const incoming = commitment.type === "cheque" && commitment.chequeDirection === "incoming";
      const saved = await saveTransaction({
        id: txId,
        kind: incoming ? "income" : "expense",
        amount: commitment.amount,
        amountMinor: commitment.amountMinor,
        originalCurrency: commitment.currency,
        at: timestampNow(),
        title: commitment.title,
        note: commitment.note ?? "",
        category: incoming ? "salary" : commitment.type === "rent" ? "home" : "bills",
        bank: commitment.bank ?? "",
        balance: null,
        source: "manual",
        accountId: commitment.accountId,
      });
      if (!saved) return;
    } else if (commitment.transactionId === txId) {
      return;
    }
    await saveCommitment(settleCommitment(commitment, txId));
    setLinkId("");
  }

  async function markCheque(id: string, status: "returned" | "cancelled") {
    const commitment = commitments.find((item) => item.id === id);
    if (!commitment) return;
    await saveCommitment({ ...commitment, status, updatedAt: timestampNow() });
  }

  async function createRule() {
    if (!canUsePlusFeature("recurring", entitlement)) return;
    const amount = parseAmountInput(amountText, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (!title.trim() || amount === null || minor === null || minor <= 0) return;
    const now = timestampNow();
    const rule = {
      id: newId(), title: title.trim(), kind, amount, amountMinor: minor, currency: settings.currency,
      category: kind === "income" ? "salary" : kind === "rent" ? "home" : "bills",
      interval: ruleInterval, nextDue: now, status: "active" as const, createdAt: now, updatedAt: now,
    };
    await saveRecurringRule(rule);
    for (const payment of generateUpcoming(rule, scheduledPayments, 45, now)) await saveScheduledPayment(payment);
    setTitle("");
    setAmountText("");
  }

  async function confirm(paymentId: string) {
    const payment = scheduledPayments.find((item) => item.id === paymentId);
    const rule = recurringRules.find((item) => item.id === payment?.ruleId);
    if (!payment || !rule || payment.status === "paid" || payment.transactionId) return;
    const txId = newId();
    const saved = await saveTransaction({
      id: txId, kind: rule.kind === "income" ? "income" : "expense", amount: payment.amount,
      amountMinor: payment.amountMinor, originalCurrency: payment.currency, at: timestampNow(),
      title: rule.title, note: "", category: rule.category, bank: "", balance: null, source: "manual",
    });
    if (!saved) return;
    await saveScheduledPayment(confirmScheduledPayment(payment, txId));
  }

  async function addDebt() {
    if (!canUsePlusFeature("debts", entitlement)) return;
    const amount = parseAmountInput(amountText, settings.currency);
    const minor = amount === null ? null : moneyToMinor(amount, settings.currency);
    if (!title.trim() || amount === null || minor === null) return;
    const now = timestampNow();
    await saveDebt({
      id: newId(), title: title.trim(), kind: debtKind, amount, amountMinor: minor, currency: settings.currency,
      counterparty: counterparty.trim() || title.trim(), status: "open", createdAt: now, updatedAt: now,
    });
  }

  const stateCopy = funding.state === "shortfall" ? t.v2.fundsShortfall : funding.state === "warning" ? t.v2.fundsWarning : t.v2.fundsSufficient;
  const stateClass = funding.state === "shortfall" ? "text-danger" : funding.state === "warning" ? "text-brand-ink" : "text-success";

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/reports" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.nav.reports}
      </AppLink>
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-black tracking-tight">{t.v2.planning}</h1>
        <p className="text-sm leading-relaxed text-muted">{t.v2.planningHint}</p>
      </header>

      <section className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
        <p className={`text-sm font-semibold ${stateClass}`}>{stateCopy}</p>
        <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.availableFunds}</span><Money value={funding.availableMinor} currency={funding.currency} /></div>
        <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.upcomingTotal}</span><Money value={funding.upcomingOutMinor} currency={funding.currency} /></div>
        <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.remainingFunds}</span><Money value={funding.remainingMinor} currency={funding.currency} /></div>
        <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.expectedIncome}</span><Money value={funding.expectedInMinor} currency={funding.currency} /></div>
        {funding.shortfallMinor > BigInt(0) && (
          <div className="flex justify-between text-sm"><span className="text-muted">{t.v2.shortfall}</span><Money value={funding.shortfallMinor} currency={funding.currency} /></div>
        )}
        {funding.earliestShortfallAt && (
          <p className="text-xs text-muted">{t.v2.earliestShortfall}: {formatDayLong(dayKey(new Date(funding.earliestShortfallAt)), locale)}</p>
        )}
        {funding.accountShortfalls.map((item) => (
          <p key={item.accountId} className="text-xs text-danger">{t.v2.accountShortfall}: {accounts.find((account) => account.id === item.accountId)?.name ?? item.accountId}</p>
        ))}
      </section>

      {reminderList.length > 0 && (
        <ul className="flex flex-col gap-2">
          {reminderList.map((reminder) => (
            <li key={reminder.id} className="rounded-2xl bg-sunken p-4 text-sm leading-relaxed">
              {locale === "fa" ? reminder.fa : reminder.en}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted">{t.v2.notifyUnsupported}</p>
      {typeof Notification !== "undefined" && Notification.permission !== "granted" && (
        <button type="button" className={secondaryButton} onClick={() => void Notification.requestPermission()}>{t.v2.notifyPermission}</button>
      )}

      <AppLink href="/app/reports/calendar" className={`${secondaryButton} h-12 text-sm`}>{t.v2.calendar}</AppLink>

      {commitments.length === 0 && recurringRules.length === 0 && debts.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-5 py-7 text-sm text-muted">{t.v2.noCommitments}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {commitments.map((commitment) => (
            <li key={commitment.id} className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
              <div className="flex justify-between gap-3">
                <span className="font-bold">{commitment.title}</span>
                <Money value={commitment.amountMinor} currency={commitment.currency} />
              </div>
              <p className="text-xs text-muted">
                {typeLabel[commitment.type]}
                {commitment.chequeDirection ? ` · ${commitment.chequeDirection === "incoming" ? t.v2.chequeIn : t.v2.chequeOut}` : ""}
                {` · ${formatDayLong(dayKey(new Date(commitment.dueAt)), locale)}`}
                {` · ${commitment.status === "pending" ? t.v2.pendingStatus : commitment.status === "returned" ? t.v2.returned : commitment.status === "cancelled" ? t.v2.cancelledStatus : t.v2.clearedStatus}`}
              </p>
              <div className="flex flex-col gap-2">
                <button type="button" className={secondaryButton} onClick={() => loadCommitment(commitment)}>{t.v2.editCommitment}</button>
                <button type="button" className={secondaryButton} onClick={() => void deleteCommitment(commitment.id)}>{t.v2.deleteCommitment}</button>
              </div>
              {commitment.status === "pending" && (
                <div className="flex flex-col gap-2">
                  <button type="button" className={secondaryButton} onClick={() => void settle(commitment.id, true)}>
                    {commitment.chequeDirection === "incoming" ? t.v2.confirmReceived : t.v2.confirmPayment}
                  </button>
                  <FieldSelect value={linkId} onChange={(event) => setLinkId(event.target.value)} aria-label={t.v2.linkTransaction}>
                    <option value="">{t.v2.linkTransaction}</option>
                    {transactions.slice(0, 20).map((tx) => (
                      <option key={tx.id} value={tx.id}>{tx.title || tx.id}</option>
                    ))}
                  </FieldSelect>
                  {linkId && <button type="button" className={secondaryButton} onClick={() => void settle(commitment.id, false)}>{t.v2.linkTransaction}</button>}
                  {commitment.type === "cheque" && (
                    <div className="flex gap-2">
                      <button type="button" className={secondaryButton} onClick={() => void markCheque(commitment.id, "returned")}>{t.v2.returned}</button>
                      <button type="button" className={secondaryButton} onClick={() => void markCheque(commitment.id, "cancelled")}>{t.v2.cancel}</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {recurringRules.map((rule) => (
        <div key={rule.id} className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
          <div className="flex justify-between gap-3">
            <span className="font-bold">{rule.title}</span>
            <Money value={rule.amountMinor} currency={rule.currency} />
          </div>
          <p className="text-xs text-muted">{t.v2.recurring}</p>
        </div>
      ))}

      {upcomingPayments(scheduledPayments).map((payment) => {
        const rule = recurringRules.find((item) => item.id === payment.ruleId);
        return (
          <div key={payment.id} className="flex flex-col gap-2 rounded-2xl bg-sunken p-4">
            <div className="flex justify-between gap-3">
              <span className="font-bold">{rule?.title}</span>
              <Money value={payment.amountMinor} currency={payment.currency} />
            </div>
            <button type="button" className={secondaryButton} onClick={() => void confirm(payment.id)}>{t.v2.confirmPayment}</button>
          </div>
        );
      })}

      {plus || editingId ? (
        <section className="flex flex-col gap-3">
          <h2 className="font-bold">{editingId ? t.v2.editCommitment : t.v2.addCommitment}</h2>
          <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t.v2.commitmentTitle} />
          <FieldSelect value={type} onChange={(event) => setType(event.target.value as CommitmentType)} aria-label={t.v2.kind}>
            {Object.entries(typeLabel).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </FieldSelect>
          <input className={inputClass} inputMode="decimal" value={amountText} onChange={(event) => setAmountText(event.target.value)} placeholder={t.v2.target} />
          <FieldSelect value={currency} onChange={(event) => setCurrency(event.target.value as Currency)} aria-label={t.settings.currency}>
            {currencies.map((value) => <option key={value} value={value}>{t.currencies[value]}</option>)}
          </FieldSelect>
          <TransactionDateField id="commitment-due" label={t.v2.dueDate} value={dueText} onChange={setDueText} locale={locale} />
          {type === "cheque" && (
            <>
              <FieldSelect value={chequeDirection} onChange={(event) => setChequeDirection(event.target.value as ChequeDirection)} aria-label={t.v2.cheque}>
                <option value="outgoing">{t.v2.chequeOut}</option>
                <option value="incoming">{t.v2.chequeIn}</option>
              </FieldSelect>
              <input className={inputClass} value={chequeNumber} onChange={(event) => setChequeNumber(event.target.value)} placeholder={t.v2.chequeNumber} />
            </>
          )}
          <details className="rounded-2xl bg-sunken p-4">
            <summary className="cursor-pointer text-sm font-semibold text-muted">{t.v2.optionalFields}</summary>
            <div className="mt-3 flex flex-col gap-3">
              <FieldSelect value={accountId} onChange={(event) => setAccountId(event.target.value)} aria-label={t.v2.bank}>
                <option value="">{t.v2.bank}</option>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </FieldSelect>
              <input className={inputClass} value={counterparty} onChange={(event) => setCounterparty(event.target.value)} placeholder={t.v2.counterparty} />
              <input className={inputClass} value={bank} onChange={(event) => setBank(event.target.value)} placeholder={t.v2.bank} />
              <FieldSelect value={interval} onChange={(event) => setInterval(event.target.value as CommitmentInterval)} aria-label={t.v2.interval}>
                <option value="once">{t.v2.once}</option>
                <option value="weekly">{t.v2.weekly}</option>
                <option value="monthly">{t.v2.monthly}</option>
                <option value="yearly">{t.v2.yearly}</option>
              </FieldSelect>
              <div className="flex flex-wrap gap-2">
                {[7, 3, 1, 0].map((day) => (
                  <button key={day} type="button" className={chipClass(reminders.includes(day))} onClick={() => setReminders((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day])}>
                    {day === 7 ? t.v2.reminder7 : day === 3 ? t.v2.reminder3 : day === 1 ? t.v2.reminder1 : t.v2.reminder0}
                  </button>
                ))}
              </div>
              <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t.v2.note} />
            </div>
          </details>
          <button type="button" className={primaryButton} onClick={() => void createCommitment()}>{t.v2.saveCommitment}</button>
          {editingId && <button type="button" className={secondaryButton} onClick={resetForm}>{t.v2.cancel}</button>}
        </section>
      ) : (
        <PlusGate feature="financialPlanning">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      )}

      {plus && (
        <section className="flex flex-col gap-3">
          <h2 className="font-bold">{t.v2.recurring}</h2>
          <FieldSelect value={kind} onChange={(event) => setKind(event.target.value as RecurringKind)} aria-label={t.v2.kind}>
            <option value="income">{t.v2.income}</option>
            <option value="expense">{t.v2.expense}</option>
            <option value="installment">{t.v2.installment}</option>
            <option value="bill">{t.v2.bill}</option>
            <option value="rent">{t.v2.rent}</option>
            <option value="subscription">{t.v2.subscription}</option>
          </FieldSelect>
          <FieldSelect value={ruleInterval} onChange={(event) => setRuleInterval(event.target.value as RecurringInterval)} aria-label={t.v2.interval}>
            <option value="weekly">{t.v2.weekly}</option>
            <option value="monthly">{t.v2.monthly}</option>
            <option value="yearly">{t.v2.yearly}</option>
          </FieldSelect>
          <button type="button" className={secondaryButton} onClick={() => void createRule()}>{t.v2.recurring}</button>
          <FieldSelect value={debtKind} onChange={(event) => setDebtKind(event.target.value as DebtKind)} aria-label={t.v2.kind}>
            <option value="debt">{t.v2.debt}</option>
            <option value="receivable">{t.v2.receivable}</option>
          </FieldSelect>
          <button type="button" className={secondaryButton} onClick={() => void addDebt()}>{t.v2.debts}</button>
        </section>
      )}
    </div>
  );
}
