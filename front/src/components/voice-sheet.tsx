"use client";

import { Check, PencilSimple, Trash } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { categoryLabel, orderedCategories } from "@/lib/categories";
import { formatDayLong, fromDayKey, todayKey } from "@/lib/dates";
import { isIranianCurrency, moneyToMinor } from "@/lib/finance";
import { formatAmountInput, formatMinorMoney, localizeDigits, newId, parseAmountInput } from "@/lib/format";
import { computeBankInventories, inventoryKey, normalizeBankKey } from "@/lib/inventory";
import { CURRENCIES } from "@/lib/records";
import { iranianBanks } from "@/lib/sms/banks";
import type { Account, Currency } from "@/lib/types";
import { parseVoiceExpenses, type VoiceExpense } from "@/lib/voice-expenses";
import { FieldSelect } from "./field-select";
import { Sheet } from "./sheet";
import { SpendingExclusion } from "./spending-exclusion";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";
import { VoiceRecorder } from "./voice-recorder";

type Draft = Omit<VoiceExpense, "amount"> & { id: string; amountText: string; accountId?: string; excludeFromSpendingPlan?: boolean };

function compatible(account: Account, currency: Currency) {
  return account.currency === currency || (isIranianCurrency(account.currency) && isIranianCurrency(currency));
}

function Playback({ audio, label }: { audio: Blob; label: string }) {
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(audio);
    if (player.current) player.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [audio]);
  return <audio controls ref={player} aria-label={label} className="h-10 w-full" controlsList="nodownload" />;
}

export function VoiceSheet() {
  const { t, settings, closeSheet, transactions, accounts, selectedDay, saveTransaction, notify } = useStore();
  const { locale, customCategories, favoriteCategories } = settings;
  const fa = locale === "fa";
  const [audio, setAudio] = useState<Blob>();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"record" | "text" | "review">("record");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [uncertain, setUncertain] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const [confirmed, setConfirmed] = useState(0);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [at] = useState(() => {
    const now = new Date();
    if (selectedDay === todayKey()) return now.getTime();
    return fromDayKey(selectedDay).setHours(now.getHours(), now.getMinutes(), 0, 0);
  });
  const inventory = useMemo(() => computeBankInventories(transactions, "IRT", accounts), [transactions, accounts]);
  const banks = useMemo(() => {
    const result = new Map(iranianBanks.map((bank) => [bank.id, bank.fa]));
    for (const { bank } of [...accounts, ...inventory.items]) {
      if (bank.trim()) result.set(normalizeBankKey(bank, ""), bank);
    }
    return result;
  }, [accounts, inventory]);

  function review(transcript: string, lowConfidence: boolean, recording?: Blob) {
    if (recording) setAudio(recording);
    setText(localizeDigits(transcript, locale));
    setUncertain(lowConfidence);
    const parsed = parseVoiceExpenses(transcript, settings.currency, [...banks.values()]);
    setNoMatch(!parsed.length);
    setDrafts(parsed.map((item) => {
      const key = normalizeBankKey(item.bank, "");
      const matches = accounts.filter((a) => item.bank && compatible(a, item.currency) &&
        normalizeBankKey(a.bank || a.name, "") === key);
      const account = matches.length === 1 ? matches[0] : undefined;
      return {
        ...item, id: newId(), bank: account?.bank ?? banks.get(key) ?? item.bank,
        accountId: account?.id, ambiguousBank: item.ambiguousBank || matches.length > 1,
        amountText: item.amount === null ? "" : formatAmountInput(String(item.amount), locale),
      };
    }));
    setMode(parsed.length ? "review" : "text");
  }

  function change(id: string, values: Partial<Draft>) {
    setDrafts((rows) => rows.map((row) => row.id === id ? { ...row, ...values } : row));
  }

  function remove(id: string) {
    setDrafts((rows) => rows.filter((row) => row.id !== id));
    if (drafts.length === 1) closeSheet();
  }

  async function confirm(row: Draft) {
    const amount = parseAmountInput(row.amountText, row.currency);
    if (lock.current || !amount || !row.title.trim() || row.ambiguousBank) return;
    lock.current = true;
    setSaving(true);
    try {
      if (await saveTransaction({
        id: row.id, kind: "expense", at, title: row.title.trim(), note: "", category: row.category,
        excludeFromSpendingPlan: row.excludeFromSpendingPlan,
        amount, originalCurrency: row.currency, bank: row.bank, accountId: row.accountId,
        source: "voice", balance: null,
      })) {
        setConfirmed((count) => count + 1);
        remove(row.id);
        notify(t.toast.saved);
      }
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const reviewing = mode === "review";
  const title = reviewing ? (fa ? "بررسی خرج‌ها" : "Review expenses") : t.add.fromVoice;
  const transcript = fa ? "متن گفتار" : "Transcript";
  return (
    <Sheet title={title} onClose={() => { if (!lock.current) closeSheet(); }}
      description={reviewing ? (fa ? "هر خرج فقط با تأیید شما ثبت می‌شود." : "Only expenses you confirm are saved.") : undefined}>
      <div className="space-y-4">
        {mode === "record" && <>
          <VoiceRecorder onText={review} />
          <button type="button" className={secondaryButton} onClick={() => setMode("text")}>
            <PencilSimple size={20} aria-hidden />{fa ? "ورود متن به‌جای ضبط" : "Enter text instead"}
          </button>
        </>}
        {audio && mode !== "record" && <Playback audio={audio} label={fa ? "پخش صدای ضبط‌شده" : "Play recording"} />}
        {mode === "text" && <>
          <label className="grid gap-2 text-sm font-semibold">
            {transcript}
            <textarea className={inputClass} dir="rtl" lang="fa" rows={4} maxLength={4000} value={text}
              placeholder="مثلاً نان سی هزار تومان از بانک ملی، قهوه صد هزار تومان از بلو"
              onChange={(event) => { setText(event.target.value); setNoMatch(false); }} />
          </label>
          {noMatch && <p role="alert" className="text-sm text-danger">
            {fa ? "مبلغی پیدا نشد. مبلغ کامل و واحد پول را برای هر خرید بگویید یا بنویسید." : "No amount found. Include a full amount and currency for each purchase."}
          </p>}
          <button type="button" className={primaryButton} disabled={!text.trim()} onClick={() => review(text, false)}>{fa ? "تشخیص خرج‌ها" : "Find expenses"}</button>
          <button type="button" className={secondaryButton} onClick={() => { setAudio(undefined); setMode("record"); }}>{fa ? "بازگشت به ضبط" : "Back to recording"}</button>
        </>}
        {reviewing && <>
          <div className="space-y-2 rounded-2xl bg-sunken p-3">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>{transcript}</span>
              {!confirmed && <button type="button" className="min-h-9 px-2 text-brand-ink" disabled={saving} onClick={() => setMode("text")}>
                {fa ? "ویرایش متن" : "Edit transcript"}
              </button>}
            </div>
            <p dir="rtl" lang="fa" className="text-sm leading-6 wrap-anywhere">{text}</p>
            {uncertain && <p role="alert" className="text-sm text-danger">{fa ? "بخشی از صدا واضح نبود. مبالغ و نام بانک‌ها را بررسی کنید." : "Speech was unclear. Check amounts and bank names."}</p>}
          </div>
          <div className="flex flex-wrap justify-between gap-1 text-sm font-semibold text-muted" role="status">
            <span>{localizeDigits(String(drafts.length), locale)} {fa ? "خرج در انتظار تأیید" : "pending"}</span>
            <span>{formatDayLong(selectedDay, locale)}</span>
          </div>
          {drafts.map((row) => {
            const amount = parseAmountInput(row.amountText, row.currency);
            const balance = inventory.items.find((item) => item.bankKey === inventoryKey(row, row.currency));
            const minor = amount && moneyToMinor(amount, row.currency);
            const bankValue = row.ambiguousBank ? "?" : row.accountId ? "account:" + row.accountId : row.bank ? "bank:" + row.bank : "";
            return (
              <fieldset key={row.id} disabled={saving} aria-label={row.title || t.form.expense}
                className="min-w-0 space-y-3 rounded-2xl border border-line p-3 text-sm font-semibold">
                <label className="grid gap-1">{t.form.titleLabel}
                  <input value={row.title} dir="auto" maxLength={120} className={inputClass} placeholder={t.form.titleHelper}
                    onChange={(e) => change(row.id, { title: e.target.value })} />
                </label>
                <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
                  <label className="grid gap-1">{t.form.amount}
                    <input dir="ltr" inputMode="decimal" value={row.amountText} className={inputClass} aria-invalid={!amount}
                      onChange={(e) => change(row.id, { amountText: formatAmountInput(e.target.value, locale), checkAmount: false })} />
                  </label>
                  <label className="grid gap-1">{fa ? "واحد پول" : "Currency"}
                    <FieldSelect value={row.currency} onChange={(e) => {
                      const currency = e.target.value as Currency;
                      const account = accounts.find((a) => a.id === row.accountId);
                      change(row.id, { currency, accountId: account && compatible(account, currency) ? account.id : undefined });
                    }}>
                      {CURRENCIES.map((unit) => <option key={unit} value={unit}>{t.currencies[unit]}</option>)}
                    </FieldSelect>
                  </label>
                </div>
                <SpendingExclusion
                  checked={!!row.excludeFromSpendingPlan}
                  onChange={(checked) => change(row.id, { excludeFromSpendingPlan: checked })}
                />
                {!amount && <p className="text-xs text-danger">{fa ? "مبلغ کامل و معتبر را وارد کنید." : "Enter a valid full amount."}</p>}
                {!!amount && row.checkAmount && <p className="text-xs leading-5 text-danger">{fa ? "مبلغ و واحد را بررسی کنید. اگر منظورتان هزار تومان است، مبلغ کامل را بنویسید." : "Check the amount and unit. Enter the full amount, including thousands."}</p>}
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                  <label className="grid min-w-0 gap-1">{t.form.bank}
                    <FieldSelect className="ps-3! pe-9! text-sm!" value={bankValue} onChange={(e) => {
                      const value = e.target.value;
                      const account = accounts.find((a) => value === "account:" + a.id);
                      change(row.id, { accountId: account?.id, bank: account?.bank ?? value.slice(5), ambiguousBank: false });
                    }}>
                      {row.ambiguousBank && <option value="?" disabled>{fa ? "انتخاب کنید" : "Choose"}</option>}
                      <option value="">{fa ? "بدون بانک" : "No bank"}</option>
                      {accounts.filter((a) => compatible(a, row.currency)).map((a) =>
                        <option key={a.id} value={"account:" + a.id}>{[a.name, a.bank].filter(Boolean).join(" · ")}</option>)}
                      {[...banks.values()].map((bank) => <option key={bank} value={"bank:" + bank}>{bank}</option>)}
                    </FieldSelect>
                  </label>
                  <label className="grid min-w-0 gap-1">{t.form.category}
                    <FieldSelect className="ps-3! pe-9! text-sm!" value={row.category} onChange={(e) => change(row.id, { category: e.target.value })}>
                      {orderedCategories(favoriteCategories, customCategories).filter((id) => id !== "transfer" && id !== "salary").map((id) =>
                        <option value={id} key={id}>{categoryLabel(id, t.categories, customCategories)}</option>)}
                    </FieldSelect>
                  </label>
                </div>
                {row.ambiguousBank ? <p className="text-xs text-danger">{fa ? "بانک یا حساب را مشخص کنید." : "Choose the bank or account."}</p>
                  : (row.bank || row.accountId) && !!minor && <p className="text-xs leading-5 text-muted">
                    {balance && balance.at < at
                      ? <>{fa ? "مانده پس از تأیید" : "Balance after confirmation"} · <bdi>{formatMinorMoney(balance.balanceMinor - BigInt(minor), locale, balance.currency)}</bdi> {t.currencies[balance.currency]}</>
                      : (fa ? "ماندهٔ قبلی برای این خرج موجود نیست. فقط خرج ثبت می‌شود." : "No earlier balance available. Only the expense will be recorded.")}
                  </p>}
                <div className="flex gap-2">
                  <button type="button" className={primaryButton} disabled={!amount || !row.title.trim() || row.ambiguousBank} onClick={() => void confirm(row)}>
                    <Check size={18} weight="bold" aria-hidden />{fa ? "تأیید و ثبت" : "Confirm expense"}
                  </button>
                  <button type="button" className="inline-flex size-13 shrink-0 items-center justify-center rounded-full bg-sunken text-muted"
                    aria-label={fa ? "کنار گذاشتن خرج" : "Discard expense"} onClick={() => remove(row.id)}>
                    <Trash size={20} aria-hidden />
                  </button>
                </div>
              </fieldset>
            );
          })}
        </>}
      </div>
    </Sheet>
  );
}
