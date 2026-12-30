"use client";

import { CaretLeft, CheckCircle, PawPrint, SpeakerHigh, SpeakerSlash, Target } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { formatDayLong, monthDays, todayKey } from "@/lib/dates";
import { minorToMoney, moneyToMinor } from "@/lib/finance";
import { formatMoneyInput, formatNumber, parseAmountInput } from "@/lib/format";
import { thresholds } from "@/lib/spending";
import type { AssistantCat, SpendingPlan } from "@/lib/types";
import { AppLink } from "./app-link";
import { CatSprite, unlockCatAudio } from "./spending-assistant";
import { FieldSelect } from "./field-select";
import { useStore } from "./store";
import { inputClass, primaryButton } from "./ui";

const levels = {
  gentle: { fa: "اگه خرجم این‌قدر باشه خوبه", en: "It’s a flexible goal" },
  steady: { fa: "باید سعی کنم خرجم همین‌قدر باشه", en: "Help me stick to it" },
  strict: { fa: "اقتصاد مقاومتی", en: "Strict saving mode" },
};

function Switch({ on, label, change, disabled }: {
  on: boolean; label: string; change: () => void; disabled: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={change} disabled={disabled}
      className="flex min-h-12 w-full items-center justify-between gap-2 text-start font-bold">
      {label}
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${on ? "bg-brand" : "bg-faint"}`}>
        <span className={`size-5 rounded-full bg-white shadow-sm motion-safe:transition-transform ${on ? "ltr:translate-x-5 rtl:-translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

export function SpendingSettings() {
  const { settings, t, saveSpendingPlan, notify, showCat } = useStore();
  const { locale, spendingPlan: plan } = settings;
  const fa = locale === "fa";
  const stage = useRef<HTMLDivElement>(null);
  const [returning, setReturning] = useState(!!plan?.assistant);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState<SpendingPlan["level"]>(plan?.level ?? "steady");
  const currency = plan?.currency ?? (settings.currency === "EUR" ? "IRT" : settings.currency);
  const [amount, setAmount] = useState(() => plan ? formatMoneyInput(String(minorToMoney(plan.limitMinor, currency)), locale, currency) : "");
  const [invalid, setInvalid] = useState(false);
  const parsed = parseAmountInput(amount, currency);
  const limitMinor = parsed && moneyToMinor(parsed, currency);
  const enabled = !!plan?.enabled;
  const today = todayKey();
  const days = monthDays(today, enabled ? plan.calendar : locale);
  const start = enabled && plan.start > days[0] ? plan.start : days[0];
  const changed = !enabled || level !== plan.level || limitMinor !== plan.limitMinor;
  const [watch, warn] = thresholds[level].map((x) => formatNumber(x, locale));
  const title = fa ? "مدیریت هزینه" : "Spending plan";

  async function save(next: SpendingPlan, greeting?: "hello" | "back" | "bye") {
    if (busy) return;
    if (greeting && next.sound) unlockCatAudio();
    setBusy(true);
    try {
      if (!await saveSpendingPlan(next)) return;
      setEditing(false);
      if (next.assistant) setReturning(true);
      if (!next.enabled) {
        setAmount(formatMoneyInput(String(minorToMoney(next.limitMinor, currency)), locale, currency));
        setLevel(next.level);
        setInvalid(false);
      }
      if (greeting) {
        showCat(next.cat, greeting);
        // Leave the entire selector clear of the cat and its bubble.
        requestAnimationFrame(() => stage.current?.scrollIntoView({
          block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        }));
      } else notify(t.toast.saved);
    } finally {
      setBusy(false);
    }
  }

  function saveLimit() {
    if (!limitMinor) return setInvalid(true);
    void save({
      enabled: true, limitMinor, level, currency,
      start: enabled ? plan.start : today, calendar: enabled ? plan.calendar : locale,
      cat: plan?.cat ?? "katayoun", assistant: plan?.assistant ?? false, sound: plan?.sound ?? true,
    }, !enabled && plan?.assistant ? "back" : undefined);
  }

  function togglePlan() {
    if (enabled) void save({ ...plan, enabled: false }, plan.assistant ? "bye" : undefined);
    else if (plan && !editing) saveLimit();
    else setEditing(!editing);
  }

  function selectCat(cat: AssistantCat) {
    if (plan) void save({ ...plan, assistant: true, cat }, "hello");
  }

  return (
    <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <header className="flex items-center gap-2">
        <AppLink className="-ms-2 grid size-10 place-items-center rounded-full active:bg-sunken" aria-label={t.settings.title} href="/app/settings">
          <CaretLeft className="rtl:rotate-180" size={22} aria-hidden />
        </AppLink>
        <h1 className="text-2xl font-black">{title}</h1>
      </header>
      <section className="rounded-2xl bg-sunken px-4 py-3">
        <div className="flex items-center gap-2">
          <Target size={24} className="shrink-0 text-brand-ink" weight="duotone" aria-hidden />
          <Switch label={fa ? "سقف خرج ماهانه" : "Monthly spending limit"} on={enabled || editing} change={togglePlan} disabled={busy} />
        </div>
        <p className="text-sm leading-6 text-muted">
          {enabled ? (fa ? `از ${formatDayLong(start, locale)} تا ${formatDayLong(days.at(-1)!, locale)}` :
            `${formatDayLong(start, locale)} – ${formatDayLong(days.at(-1)!, locale)}`) :
            (fa ? "خرج‌های امروز تا آخر ماه حساب می‌شن. اول هر ماه با همین سقف از صفر شروع می‌کنی." :
              "Count expenses from today through month end. Each new month starts at zero with the same limit.")}
        </p>
        {!enabled && !editing && (
          <div className="mt-4 flex items-end justify-center gap-1" aria-hidden>
            <CatSprite cat="katayoun" pose={7} className="size-28" />
            <CatSprite cat="eskandar" pose={0} className="size-28" />
          </div>
        )}
      </section>
      {(enabled || editing) && (
        <form className="grid min-w-0 gap-4" onSubmit={(event) => { event.preventDefault(); saveLimit(); }}>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">
            {fa ? "تا آخر ماه چقدر می‌خوای خرج کنی؟" : "How much can you spend by month end?"}
            <span className="relative">
              <input type="text" dir="ltr" inputMode={currency === "USD" ? "decimal" : "numeric"} value={amount}
                aria-label={fa ? "مبلغ سقف هزینه" : "Spending limit"} aria-invalid={invalid}
                placeholder={fa ? "۰" : "0"} className={`${inputClass} pe-20! font-bold`}
                onChange={(event) => { setInvalid(false); setAmount(formatMoneyInput(event.target.value, locale, currency)); }} />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted">{t.currencies[currency]}</span>
            </span>
            {invalid && <span role="alert" className="text-xs text-danger">{fa ? "مبلغ معتبر و بیشتر از صفر وارد کن." : "Enter a valid amount above zero."}</span>}
          </label>
          <label className="grid min-w-0 gap-2 text-sm font-semibold">
            {fa ? "چقدر سخت بگیرم؟" : "How strict should I be?"}
            <FieldSelect className="text-sm!" value={level} onChange={(e) => setLevel(e.target.value as SpendingPlan["level"])}>
              {Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label[locale]}</option>)}
            </FieldSelect>
            <span className="text-xs font-normal text-muted">
              {fa ? `یادآوری از ${watch}٪، هشدار جدی از ${warn}٪ سقف خرج` : `Reminders at ${watch}%, stronger warnings at ${warn}%`}
            </span>
          </label>
          {changed && <button className={primaryButton} disabled={busy}>
            {enabled ? (fa ? "ذخیره تغییرات" : "Save changes") : (fa ? "فعال‌کردن مدیریت هزینه" : "Enable spending plan")}
          </button>}
        </form>
      )}
      {enabled && (
        <section className="border-t border-line pt-3">
          <div className="flex items-center gap-2">
            <PawPrint weight="duotone" className="shrink-0 text-brand-ink" size={24} aria-hidden />
            <Switch on={plan.assistant} label={fa ? "دستیار خرج" : "Spending assistant"} disabled={busy}
              change={() => void save({ ...plan, assistant: !plan.assistant }, plan.assistant ? "bye" : returning ? "back" : "hello")} />
          </div>
          <p className="text-sm leading-6 text-muted">{fa ? "بعد از هر خرج، یه گربه بهت می‌گه اوضاع چطوره." : "Get a short Persian reaction after each expense."}</p>
          {plan.assistant && <>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(["katayoun", "eskandar"] as const).map((cat) => {
                const active = plan.cat === cat;
                const name = cat === "katayoun" ? (fa ? "کتایون" : "Katayoun") : (fa ? "اسکندر" : "Eskandar");
                return (
                  <button type="button" key={cat} disabled={busy} onClick={() => selectCat(cat)} aria-pressed={active}
                    className={`relative flex flex-col items-center gap-2 rounded-2xl border py-3 transition-colors ${active ? "border-brand bg-brand-soft" : "border-line bg-surface"}`}>
                    {active && <CheckCircle weight="fill" className="absolute start-2 top-2 text-brand-ink" size={19} aria-hidden />}
                    <CatSprite cat={cat} pose={active ? 7 : 0} className="size-24" />
                    <strong>{name}</strong>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              {plan.sound ? <SpeakerHigh size={20} aria-hidden /> : <SpeakerSlash size={20} aria-hidden />}
              <Switch label={fa ? "صدای فارسی" : "Persian voice"} on={plan.sound} disabled={busy}
                change={() => void save({ ...plan, sound: !plan.sound }, plan.sound ? undefined : "hello")} />
            </div>
          </>}
          <div ref={stage} aria-hidden className="h-36 scroll-mb-48" />
        </section>
      )}
    </div>
  );
}
