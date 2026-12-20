"use client";

import { Prohibit } from "@phosphor-icons/react";
import { formatTime } from "@/lib/dates";
import { transactionCurrency } from "@/lib/finance";
import { localizeDigits } from "@/lib/format";
import type { Transaction } from "@/lib/types";
import { CategoryIcon } from "./category-icon";
import { Money } from "./money";
import { useStore } from "./store";

export function TransactionRow({
  tx,
  showTime = true,
  showUnnecessaryAction = false,
}: {
  tx: Transaction;
  showTime?: boolean;
  showUnnecessaryAction?: boolean;
}) {
  const { t, settings, accounts, openSheet, toggleUnnecessary } = useStore();
  const untitled = !tx.title;
  const balanceOnly = !!tx.smsBalanceOnly;
  const unnecessary = !balanceOnly && tx.kind === "expense" && !!tx.unnecessary;
  const locale = settings.locale;
  const bank = tx.bank === tx.title ? "" : localizeDigits(tx.bank, locale);
  const accountLabel = (id?: string) => localizeDigits(accounts.find((account) => account.id === id)?.name ?? id ?? "", locale);
  const route =
    tx.kind === "transfer"
      ? [accountLabel(tx.fromAccount), accountLabel(tx.toAccount)].filter(Boolean).join(locale === "fa" ? " \u2190 " : " \u2192 ")
      : accountLabel(tx.accountId);
  const meta = [showTime ? formatTime(tx.at, locale) : "", route || localizeDigits(tx.note, locale) || bank]
    .filter(Boolean)
    .join("  |  ");

  return (
    <div className="flex w-full items-center gap-2">
      <button
        type="button"
        onClick={() => openSheet({ type: "tx", id: tx.id })}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 text-start transition-colors active:bg-sunken focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span
          className={`inline-flex size-11 shrink-0 items-center justify-center rounded-2xl ${
            unnecessary
              ? "bg-brand-soft text-brand-ink"
              : untitled
                ? "bg-brand-soft text-brand-ink"
                : "bg-sunken text-ink"
          }`}
        >
          <CategoryIcon category={tx.category} size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={`truncate font-semibold ${untitled ? "text-brand-ink" : ""}`} dir="auto">
            {balanceOnly && untitled ? (locale === "fa" ? "گزارش موجودی" : "Balance statement") : untitled ? t.day.untitled : localizeDigits(tx.title, locale)}
          </span>
          {meta && <span className="truncate text-sm text-muted" dir="auto">{meta}</span>}
          {unnecessary && <span className="text-xs font-medium text-brand-ink">{locale === "fa" ? "غیرضروری" : "Unnecessary"}</span>}
        </span>
        <Money
          value={balanceOnly ? tx.balance ?? 0 : tx.amount}
          currency={(balanceOnly ? tx.balanceCurrency : undefined) ?? transactionCurrency(tx, settings.currency)}
          sign={balanceOnly ? undefined : tx.kind === "income" ? "+" : tx.kind === "expense" ? "-" : undefined}
          className={`shrink-0 text-base font-bold ${
            balanceOnly ? "text-muted" : tx.kind === "income"
              ? "text-brand-ink"
              : tx.kind === "transfer"
                ? "text-muted"
                : ""
          }`}
        />
      </button>
      {showUnnecessaryAction && tx.kind === "expense" && !balanceOnly && (
        <button
          type="button"
          aria-pressed={unnecessary}
          onClick={() => toggleUnnecessary([tx.id])}
          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors active:scale-95 ${
            unnecessary ? "bg-brand text-on-brand" : "bg-sunken text-muted"
          }`}
        >
          <Prohibit size={13} weight={unnecessary ? "bold" : "regular"} aria-hidden />
          {unnecessary ? t.month.unmarkUnnecessary : t.month.markUnnecessary}
        </button>
      )}
    </div>
  );
}
