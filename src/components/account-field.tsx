"use client";

import { localizeDigits } from "@/lib/format";
import { normalizeSearchText } from "@/lib/transaction-query";
import type { Account } from "@/lib/types";
import { useStore } from "./store";
import { chipClass, inputClass } from "./ui";

export function resolveAccountInput(value: string, accounts: readonly Account[]) {
  const trimmed = value.trim();
  if (accounts.some((account) => account.id === trimmed)) return trimmed;
  const key = normalizeSearchText(trimmed);
  const matches = accounts.filter((account) => normalizeSearchText(account.name) === key);
  return matches.length === 1 ? matches[0].id : trimmed;
}

export function AccountField({
  id,
  label,
  value,
  onChange,
  suggestions,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: { id: string; label: string }[];
  error?: string;
}) {
  const { t, settings } = useStore();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        value={suggestions.find((item) => item.id === value)?.label ?? localizeDigits(value, settings.locale)}
        maxLength={40}
        autoComplete="off"
        dir="auto"
        placeholder={t.form.accountPlaceholder}
        onChange={(event) => onChange(localizeDigits(event.target.value, settings.locale))}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClass}
      />
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {suggestions.map(({ id, label: name }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              className={chipClass(value === id)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
