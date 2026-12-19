"use client";

import { formatMinorMoney, formatMoney } from "@/lib/format";
import type { Currency } from "@/lib/types";
import { useStore } from "./store";

export function Money({
  value,
  currency,
  sign,
  className = "",
  unitClassName = "text-[0.6em] font-medium text-muted",
}: {
  /** Bigints are exact minor units. Numbers support existing display-only callers. */
  value: number | bigint;
  currency?: Currency;
  sign?: "+" | "-";
  className?: string;
  unitClassName?: string;
}) {
  const { settings, t } = useStore();
  const unit = currency ?? settings.currency;
  const hidden = settings.hideAmounts === true;
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1 tabular-nums ${className}`}>
      <bdi>
        {hidden ? "••••" : (
          <>
            {sign === "+" ? "+" : sign === "-" ? "\u2212" : ""}
            {typeof value === "bigint" ? formatMinorMoney(value, settings.locale, unit) : formatMoney(value, settings.locale, unit)}
          </>
        )}
      </bdi>
      <span className={unitClassName}>{t.currencies[unit]}</span>
    </span>
  );
}
