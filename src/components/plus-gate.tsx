"use client";

import { useState } from "react";
import { canUsePlusFeature, type PlusFeature } from "@/lib/entitlements";
import { AppLink } from "./app-link";
import { useStore } from "./store";
import { ghostButton, primaryButton } from "./ui";

export function PlusGate({ feature, children }: { feature: PlusFeature; children: React.ReactNode }) {
  const { t, entitlement } = useStore();
  const [dismissed, setDismissed] = useState(false);
  if (canUsePlusFeature(feature, entitlement)) return <>{children}</>;
  if (dismissed) return <p className="text-sm leading-relaxed text-muted">{t.v2.dataSafe}</p>;
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
      <p className="font-bold">{t.v2.plusNeeded}</p>
      <p className="text-sm leading-relaxed text-muted">{t.v2.plusBody}</p>
      <p className="text-sm leading-relaxed text-muted">{t.v2.dataSafe}</p>
      <AppLink href="/app/settings/plus" className={`${primaryButton} h-12 text-sm`}>{t.v2.upgrade}</AppLink>
      <button type="button" className={ghostButton} onClick={() => setDismissed(true)}>{t.v2.dismiss}</button>
    </div>
  );
}

export function entitlementLabel(status: ReturnType<typeof useStore>["entitlement"]["status"], t: ReturnType<typeof useStore>["t"]) {
  if (status === "plus-active") return t.v2.plusActive;
  if (status === "payment-pending") return t.v2.pending;
  if (status === "plus-expired") return t.v2.expired;
  if (status === "verification-unavailable") return t.v2.unavailable;
  return t.v2.free;
}
