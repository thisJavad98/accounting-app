"use client";

import { CalendarBlank, CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useState } from "react";
import { formatDateInput, parseDateInput } from "@/lib/date-input";
import { localizeDigits } from "@/lib/format";
import {
  addDays,
  formatDayLong,
  formatDayNumber,
  formatMonth,
  formatWeekdayShort,
  monthDays,
  shiftMonth,
  todayKey,
  weekdayIndex,
} from "@/lib/dates";
import type { Locale } from "@/lib/types";
import { inputClass } from "./ui";

export function TransactionDateField({ id, label, value, onChange, locale, error }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  error?: string;
}) {
  const [month, setMonth] = useState<string | null>(null);
  const selected = parseDateInput(value, locale);
  const today = todayKey();
  const fa = locale === "fa";
  const Previous = fa ? CaretRight : CaretLeft;
  const Next = fa ? CaretLeft : CaretRight;
  const navClass = "flex size-10 items-center justify-center rounded-full text-muted hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand";
  const days = month ? monthDays(month, locale) : [];
  const lead = days.length ? weekdayIndex(days[0], locale) : 0;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="relative">
        <input
          id={id}
          dir="ltr"
          value={value}
          placeholder={fa ? "۱۴۰۵/۰۱/۰۱" : "YYYY-MM-DD"}
          autoComplete="off"
          maxLength={10}
          onChange={(event) => onChange(localizeDigits(event.target.value, locale))}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${inputClass} ${fa ? "pl-11" : "pr-11"} text-start tabular-nums`}
        />
        <button
          type="button"
          aria-label={fa ? `تقویم ${label}` : `${label} calendar`}
          aria-expanded={month !== null}
          aria-controls={month ? `${id}-calendar` : undefined}
          onClick={() => setMonth(month ? null : selected ?? today)}
          className={`${navClass} absolute inset-y-0 end-1 my-auto`}
        >
          <CalendarBlank size={19} aria-hidden />
        </button>
      </div>
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
      {month && (
        <div id={`${id}-calendar`} className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2">
          <div className="flex items-center justify-between">
            <button type="button" className={navClass} aria-label={fa ? "ماه قبل" : "Previous month"} onClick={() => setMonth(shiftMonth(month, locale, -1))}>
              <Previous aria-hidden />
            </button>
            <span className="text-center text-sm font-semibold" aria-live="polite">{formatMonth(month, locale)}</span>
            <button type="button" className={navClass} aria-label={fa ? "ماه بعد" : "Next month"} onClick={() => setMonth(shiftMonth(month, locale, 1))}>
              <Next aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden>
            {Array.from({ length: 7 }, (_, index) => <span key={index}>{formatWeekdayShort(addDays(days[0], index - lead), locale)}</span>)}
          </div>
          <div className="grid grid-cols-7 text-center">
            {Array.from({ length: lead }, (_, index) => <span key={index} aria-hidden />)}
            {days.map((day) => (
              <button
                key={day}
                type="button"
                aria-label={formatDayLong(day, locale)}
                aria-pressed={selected === day}
                aria-current={day === today ? "date" : undefined}
                className={`min-h-9 rounded-lg text-sm font-medium focus-visible:ring-2 focus-visible:ring-brand ${selected === day ? "bg-brand text-on-brand" : "hover:bg-sunken"}`}
                onClick={() => {
                  onChange(formatDateInput(day, locale));
                  setMonth(null);
                  document.getElementById(id)?.focus();
                }}
              >
                {formatDayNumber(day, locale)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
