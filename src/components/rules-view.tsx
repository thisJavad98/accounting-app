"use client";

import { CaretLeft } from "@phosphor-icons/react";
import { useState } from "react";
import { categoryLabel } from "@/lib/categories";
import { canUsePlusFeature } from "@/lib/entitlements";
import { newId, timestampNow } from "@/lib/format";
import type { CategoryId } from "@/lib/types";
import type { CategoryRuleMatch } from "@/lib/v2-types";
import { AppLink } from "./app-link";
import { FieldSelect } from "./field-select";
import { PlusGate } from "./plus-gate";
import { useStore } from "./store";
import { inputClass, primaryButton } from "./ui";

export function RulesView() {
  const { t, settings, entitlement, categoryRules, saveCategoryRule, deleteCategoryRule } = useStore();
  const [pattern, setPattern] = useState("");
  const [bank, setBank] = useState("");
  const [match, setMatch] = useState<CategoryRuleMatch>("title");
  const [category, setCategory] = useState<CategoryId>("grocery");
  const plus = canUsePlusFeature("categoryRules", entitlement);

  async function addRule() {
    if (!plus || !pattern.trim()) return;
    const now = timestampNow();
    await saveCategoryRule({
      id: newId(),
      match,
      pattern: pattern.trim(),
      bank: match === "bank-title" ? bank.trim() || undefined : undefined,
      category,
      createdAt: now,
      updatedAt: now,
    });
    setPattern("");
    setBank("");
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/settings/plus" className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.v2.plus}
      </AppLink>
      <h1 className="text-2xl font-black tracking-tight">{t.v2.rules}</h1>
      {categoryRules.length > 0 && (
        <ul className="flex flex-col gap-2">
          {categoryRules.map((rule) => (
            <li key={rule.id} className="flex items-center justify-between gap-3 rounded-2xl bg-sunken p-4 text-sm">
              <span>{rule.pattern} → {categoryLabel(rule.category, t.categories, settings.customCategories)}</span>
              <button type="button" className="text-sm font-semibold text-muted" onClick={() => void deleteCategoryRule(rule.id)}>{t.v2.cancel}</button>
            </li>
          ))}
        </ul>
      )}
      {plus ? (
        <section className="flex flex-col gap-3">
          <FieldSelect value={match} onChange={(event) => setMatch(event.target.value as CategoryRuleMatch)} aria-label={t.v2.kind}>
            <option value="title">{t.v2.matchTitle}</option>
            <option value="merchant">{t.v2.matchMerchant}</option>
            <option value="bank-title">{t.v2.matchBank}</option>
          </FieldSelect>
          <input className={inputClass} value={pattern} onChange={(event) => setPattern(event.target.value)} placeholder={t.v2.pattern} />
          {match === "bank-title" && (
            <input className={inputClass} value={bank} onChange={(event) => setBank(event.target.value)} placeholder={t.v2.bank} />
          )}
          <FieldSelect value={category} onChange={(event) => setCategory(event.target.value)} aria-label={t.v2.category}>
            {Object.entries(t.categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </FieldSelect>
          <button type="button" className={primaryButton} onClick={() => void addRule()}>{t.v2.rules}</button>
        </section>
      ) : (
        <PlusGate feature="categoryRules">
          <p className="text-sm text-muted">{t.v2.existingRecords}</p>
        </PlusGate>
      )}
      {!plus && categoryRules.length > 0 && <p className="text-sm text-muted">{t.v2.existingRecords}</p>}
    </div>
  );
}
