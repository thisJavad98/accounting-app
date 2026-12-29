"use client";

import { Bank, Check, ClipboardText, Info, Plus, X } from "@phosphor-icons/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { dayKey, formatDayLong, formatTime } from "@/lib/dates";
import { recordedAccountMovement } from "@/lib/finance";
import { MAX_SMS_LENGTH } from "@/lib/sms-parser";
import { formatNumber, localizeDigits } from "@/lib/format";
import { computeBankInventories, detectSmsInventoryPreview } from "@/lib/inventory";
import { useLivePrices } from "@/lib/use-live-prices";

import { Money } from "./money";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

export function BankInventoryCard() {
  const { t, settings, transactions, accounts, openSheet, receiveSms } = useStore();
  const locale = settings.locale;
  const currency = settings.currency;
  const hintId = useId();
  const hintRef = useRef<HTMLDivElement>(null);

  const [isAdding, setIsAdding] = useState(false);
  const [rawSms, setRawSms] = useState("");
  const [error, setError] = useState("");
  const [movementOpen, setMovementOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);

  useEffect(() => {
    if (!hintOpen) return;
    const close = (event: PointerEvent) => {
      if (!hintRef.current?.contains(event.target as Node)) setHintOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHintOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [hintOpen]);

  const { irrPerUsd } = useLivePrices(currency);
  const summary = useMemo(() => computeBankInventories(transactions, currency, accounts, irrPerUsd), [transactions, currency, accounts, irrPerUsd]);
  const adjusted = summary.items.some((item) => item.adjusted);
  const preview = useMemo(() => detectSmsInventoryPreview(rawSms, currency, irrPerUsd), [rawSms, currency, irrPerUsd]);
  const accountNames = useMemo(() => new Map(accounts.map((account) => [account.id, account.name])), [accounts]);
  const movement = useMemo(() => movementOpen ? accounts.map((account) => ({
    account,
    net: recordedAccountMovement(transactions, account.id, currency, irrPerUsd),
  })).filter((entry) => entry.net.size > 0) : [], [movementOpen, accounts, transactions, currency, irrPerUsd]);

  async function pasteFromClipboard() {
    setError("");
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError(t.sms.clipboardNotSms);
        return;
      }
      if (text.length + rawSms.length + 2 > MAX_SMS_LENGTH) {
        setError(t.smartSms.tooLong);
        return;
      }
      setRawSms((prev) => {
        const next = localizeDigits(text.trim(), locale);
        return prev.trim() ? `${prev.trim()}\n\n${next}` : next;
      });
    } catch {
      setError(t.sms.clipboardDenied);
    }
  }

  async function handleSaveInventory() {
    if (preview.items.length === 0 || !await receiveSms(rawSms)) {
      setError(t.inventory.noBalanceFound);
      return;
    }
    setRawSms("");
    setError("");
    setIsAdding(false);
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <Bank size={20} weight="duotone" aria-hidden />
          </span>
          <div className="flex flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-bold tracking-wide text-muted">
                {t.inventory.title}
              </h2>
              {summary.count > 0 && (
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-ink">
                  {locale === "fa" ? `${formatNumber(summary.count, locale)} مانده` : `${formatNumber(summary.count, locale)} balances`}
                </span>
              )}
            </div>

          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => openSheet({ type: "balance", id: null })}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-brand px-3 text-xs font-bold text-on-brand transition-transform active:scale-95"
          >
            <Plus size={13} weight="bold" aria-hidden />
            {t.inventory.addBalance}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAdding((prev) => !prev);
              setRawSms("");
              setError("");
            }}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-page px-3 text-xs font-bold text-muted transition-transform active:scale-95"
          >
            {isAdding ? (
              <>
                <X size={13} weight="bold" aria-hidden />
                {t.inventory.closeSmsAction}
              </>
            ) : (
              t.inventory.addSmsAction
            )}
          </button>
        </div>
      </div>

      {summary.count > 0 ? (
        <div className="flex flex-col gap-1 rounded-xl bg-page/70 px-3.5 py-2.5">
          <div ref={hintRef} className="relative flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted">
              {adjusted ? (locale === "fa" ? "ماندهٔ برآوردی پس از خرج‌ها" : "Estimated balances after expenses")
                : (locale === "fa" ? "آخرین مانده‌های اعلام‌شدهٔ بانک" : "Latest reported bank balances")}
            </span>
            <button
              type="button"
              aria-label={t.inventory.latestHintLabel}
              aria-expanded={hintOpen}
              aria-controls={hintId}
              onClick={() => setHintOpen((open) => !open)}
              className="inline-flex size-6 items-center justify-center rounded-full text-muted transition-colors hover:bg-page hover:text-ink"
            >
              <Info size={14} weight="bold" aria-hidden />
            </button>
            {hintOpen && (
              <p
                id={hintId}
                role="tooltip"
                className="absolute start-0 top-full z-10 mt-1 w-[min(18rem,calc(100vw-4rem))] rounded-xl bg-ink px-3 py-2 text-xs leading-relaxed text-bg shadow-lg"
              >
                {t.inventory.latestHint}
              </p>
            )}
          </div>
          {[...summary.totals].map(([unit, amount]) => (
            <Money key={unit} currency={unit} value={amount} className="text-2xl font-black tracking-tight text-brand-ink"
              unitClassName="text-xs font-semibold text-muted" />
          ))}
        </div>
      ) : !isAdding && (
        <p className="rounded-xl bg-page/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted">{t.inventory.emptyHint}</p>
      )}

      {isAdding && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-page p-3">
          <textarea
            value={rawSms}
            onChange={(e) => {
              setRawSms(localizeDigits(e.target.value, locale));
              setError("");
            }}
            maxLength={MAX_SMS_LENGTH}
            rows={4}
            aria-label={t.inventory.smsPlaceholder}
            placeholder={t.inventory.smsPlaceholder}
            className={`${inputClass} h-auto py-2.5 leading-relaxed`}
          />

          {preview.items.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl bg-brand-soft/60 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-brand-ink">
                  {t.inventory.previewLabel(formatNumber(preview.items.length, locale))}
                </span>
              </div>

              <ul className="flex flex-col divide-y divide-line/60">
                {preview.items.map((item) => (
                  <li key={item.bankKey} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <span className="truncate font-semibold">
                      {localizeDigits(item.bank || item.title || t.inventory.unknownBank, locale)}
                    </span>
                    {item.currency ? (
                      <Money value={item.balance} currency={item.currency} className="font-bold text-brand-ink"
                        unitClassName="text-[10px] text-muted" />
                    ) : (
                      <span className="font-bold tabular-nums">{formatNumber(item.balance, locale)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <p className="text-xs font-medium text-danger">{error}</p>}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={pasteFromClipboard}
              className={`${secondaryButton} h-10 px-3 text-xs`}
            >
              <ClipboardText size={16} aria-hidden />
              {t.inventory.pasteClipboard}
            </button>
            <button
              type="button"
              onClick={handleSaveInventory}
              className={`${primaryButton} h-10 px-3 text-xs`}
            >
              <Check size={16} weight="bold" aria-hidden />
              {locale === "fa" ? "بررسی پیامک" : "Review SMS"}
            </button>
          </div>
        </div>
      )}

      {summary.count > 0 && (
        <ul className="flex flex-col divide-y divide-line">
          {summary.items.map((item) => {
            const accountName = item.accountId ? accountNames.get(item.accountId) : undefined;
            const label = item.bank || accountName || t.inventory.unknownBank;
            const dKey = dayKey(new Date(item.at));
            return (
              <li key={item.bankKey}>
                <button
                  type="button"
                  onClick={() => openSheet({ type: "balance", id: item.id })}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-start transition-opacity active:opacity-70"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold">{label}</span>
                      <span className="shrink-0 rounded-md bg-page px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                        {item.adjusted ? (locale === "fa" ? "برآوردی" : "Estimated") : t.inventory.lastInventoryBadge}
                      </span>
                    </div>
                    <span className="text-xs text-muted tabular-nums">
                      {formatDayLong(dKey, locale)} · {formatTime(item.at, locale)}
                      {!!item.accountSuffix && <> · <bdi>{localizeDigits(item.accountSuffix, locale)}</bdi></>}
                    </span>
                  </div>
                  <Money
                    value={item.balanceMinor}
                    currency={item.currency}
                    className="shrink-0 text-sm font-extrabold"
                    unitClassName="text-xs font-medium text-muted"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {accounts.length > 0 && (
        <details onToggle={(event) => setMovementOpen(event.currentTarget.open)} className="rounded-xl bg-page/70 px-3 py-2.5">
          <summary className="cursor-pointer text-xs font-semibold">
            {locale === "fa" ? "خالص جابه‌جایی ثبت‌شدهٔ حساب‌ها" : "Recorded account movement"}
          </summary>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {locale === "fa" ? "این جمع فقط بر اساس تراکنش‌های ثبت‌شده است و ماندهٔ حساب را نشان نمی‌دهد." : "This is net movement from recorded transactions. Account balances depend on the opening balance and complete history."}
          </p>
          {movement.length > 0 && (
            <ul className="mt-2 space-y-1">
              {movement.map(({ account, net }) => <li key={account.id} className="flex flex-wrap justify-between gap-2 text-xs">
                <span>{localizeDigits(account.name, locale)}</span>
                <span className="flex flex-wrap gap-2">
                  {[...net].map(([unit, amount]) => <Money key={unit} currency={unit} value={amount} className="font-bold" />)}
                </span>
              </li>)}
            </ul>
          )}
        </details>
      )}
    </section>
  );
}
