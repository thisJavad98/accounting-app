"use client";

import { convertDisplayMoney, convertMinor } from "@/lib/finance";
import { formatMinorMoney, formatMoney } from "@/lib/format";
import type { Currency } from "@/lib/types";
import { useLivePrices } from "@/lib/use-live-prices";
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
  const source = currency ?? settings.currency;
  const { irrPerUsd } = useLivePrices(settings.currency);
  const target = settings.currency === "EUR" ? "IRT" : settings.currency;
  let unit = source;
  let shown: number | bigint = value;
  if (typeof value === "bigint") {
    const converted = convertMinor(value, source, target, irrPerUsd);
    if (converted !== null) {
      unit = target;
      shown = converted;
    }
  } else {
    const converted = convertDisplayMoney(value, source, target, irrPerUsd);
    if (converted !== null) {
      unit = target;
      shown = converted;
    } else if (source === target) {
      shown = value;
    }
  }
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1 tabular-nums ${className}`}>
      <bdi>
        {sign === "+" ? "+" : sign === "-" ? "\u2212" : ""}
        {typeof shown === "bigint" ? formatMinorMoney(shown, settings.locale, unit) : formatMoney(shown, settings.locale, unit)}
      </bdi>
      <span className={unitClassName}>{t.currencies[unit]}</span>
    </span>
  );
}
