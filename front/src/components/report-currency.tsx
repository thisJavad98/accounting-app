"use client";

import type { Currency } from "@/lib/types";
import { FieldSelect } from "./field-select";
import { useStore } from "./store";

export function ReportCurrency({
  currencies,
  selected,
  onChange,
}: {
  currencies: Currency[];
  selected: Currency;
  onChange: (currency: Currency) => void;
}) {
  const { t, settings } = useStore();
  if (currencies.length < 2) return null;
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-medium">
      {settings.locale === "fa" ? "واحد پول گزارش" : "Report currency"}
      <FieldSelect className="w-auto!" value={selected} onChange={(event) => onChange(event.target.value as Currency)}>
        {currencies.map((currency) => <option key={currency} value={currency}>{t.currencies[currency]}</option>)}
      </FieldSelect>
    </label>
  );
}
