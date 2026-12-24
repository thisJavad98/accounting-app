"use client";

import { useEffect, useMemo } from "react";
import { lastExpenseDay, PUSH_SETTINGS_EVENT, syncPush } from "@/lib/push-client";
import { useAuth } from "./auth-provider";
import { useStore } from "./store";

export function PushLifecycle() {
  const { settings, transactions, openSheet } = useStore();
  const { user, ready } = useAuth();
  const expenseDay = useMemo(() => lastExpenseDay(transactions), [transactions]);

  useEffect(() => {
    if (!ready) return;
    const sync = () => { void syncPush(settings.locale, expenseDay).catch(() => {}); };
    const visible = () => { if (document.visibilityState === "visible") sync(); };
    const timer = window.setTimeout(sync, 500);
    window.addEventListener("online", sync);
    window.addEventListener(PUSH_SETTINGS_EVENT, sync);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener(PUSH_SETTINGS_EVENT, sync);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [ready, user?.id, settings.locale, expenseDay]);

  useEffect(() => {
    function openReminder() {
      if (location.hash !== "#add-expense") return;
      history.replaceState(history.state, "", location.pathname + location.search);
      openSheet({ type: "tx", id: null, kind: "expense" });
    }
    openReminder();
    window.addEventListener("hashchange", openReminder);
    return () => window.removeEventListener("hashchange", openReminder);
  }, [openSheet]);
  return null;
}
