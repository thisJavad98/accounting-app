"use client";

import { ArrowsClockwise } from "@phosphor-icons/react";
import { useState } from "react";
import { updateApplication } from "@/lib/app-update";
import { primaryButton } from "./ui";
import { useStore } from "./store";

export function UpdateAppButton({
  className = primaryButton,
  onOffline,
  onStart,
}: {
  className?: string;
  onOffline?: () => void;
  onStart?: () => void;
}) {
  const { t, notify } = useStore();
  const [busy, setBusy] = useState(false);

  async function onUpdate() {
    if (busy) return;
    setBusy(true);
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setBusy(false);
      if (onOffline) onOffline();
      else notify(t.settings.updateAppOffline, "error");
      return;
    }
    onStart?.();
    const result = await updateApplication();
    if (result === "offline") {
      setBusy(false);
      if (onOffline) onOffline();
      else notify(t.settings.updateAppOffline, "error");
    }
  }

  return (
    <button type="button" className={className} onClick={() => void onUpdate()} disabled={busy} aria-busy={busy}>
      <ArrowsClockwise size={18} weight="bold" aria-hidden className={busy ? "animate-spin" : undefined} />
      {busy ? t.settings.updateAppBusy : t.settings.updateApp}
    </button>
  );
}
