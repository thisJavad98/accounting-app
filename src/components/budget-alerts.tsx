"use client";

import { useEffect } from "react";
import { budgetProgress, crossedThresholds } from "@/lib/budgets";
import { v2 } from "@/lib/v2-copy";
import { useStore } from "./store";

function alertText(threshold: number, locale: "fa" | "en") {
  const words = v2[locale];
  if (threshold === 101) return words.alertOver;
  if (threshold >= 100) return words.alert100;
  if (threshold >= 80) return words.alert80;
  return words.alert50;
}

export function BudgetAlerts() {
  const {
    settings, budgets, transactions, budgetAlertReceipts, rememberBudgetAlerts, notify,
  } = useStore();
  useEffect(() => {
    if (settings.budgetAlerts === false) return;
    const hits = budgets
      .filter((budget) => !budget.archived)
      .flatMap((budget) => crossedThresholds(budgetProgress(budget, transactions, settings.locale, settings.currency), budgetAlertReceipts));
    if (!hits.length) return;
    const next = [...budgetAlertReceipts, ...hits.map((hit) => hit.key)];
    void rememberBudgetAlerts(next);
    for (const hit of hits) {
      const budget = budgets.find((item) => hit.key.startsWith(`${item.id}:`));
      const message = `${budget?.name ?? v2[settings.locale].budgets}: ${alertText(hit.threshold, settings.locale)}`;
      notify(message, hit.threshold >= 100 ? "error" : "announce", "/app/budgets");
      if (settings.browserNotifications && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try { new Notification(message); } catch { /* Some browsers block Notification construction. */ }
      }
    }
  }, [budgetAlertReceipts, budgets, notify, rememberBudgetAlerts, settings.budgetAlerts, settings.browserNotifications, settings.currency, settings.locale, transactions]);

  return null;
}
