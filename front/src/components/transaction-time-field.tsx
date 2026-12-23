"use client";

import { formatTimeText } from "@/lib/date-input";
import { toLatinDigits } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { inputClass } from "./ui";

export function TransactionTimeField({ id, label, value, onChange, locale, error }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  error?: string;
}) {
  const fa = locale === "fa";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <input
        id={id}
        inputMode="numeric"
        dir="ltr"
        autoComplete="off"
        maxLength={5}
        placeholder={fa ? "۱۴:۳۰" : "HH:MM"}
        value={formatTimeText(value, locale)}
        onChange={(event) => onChange(toLatinDigits(event.target.value).replace("٫", ":"))}
        onBlur={() => {
          const latin = toLatinDigits(value).trim();
          if (/^([01]\d|2[0-3]):([0-5]\d)$/.test(latin)) onChange(latin);
        }}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${inputClass} text-start tabular-nums`}
      />
      {error && <p id={`${id}-error`} className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
