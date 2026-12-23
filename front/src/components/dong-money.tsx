"use client";

import { Money } from "./money";
import { useStore } from "./store";

export function DongMoney({ rial, className }: { rial: number; className?: string }) {
  const { settings } = useStore();
  const amount = Number(rial) || 0;
  if (settings.currency === "IRT" && amount % 10 !== 0) {
    return <Money value={amount} currency="IRR" className={className} />;
  }
  if (settings.currency === "IRT") {
    return <Money value={amount / 10} currency="IRT" className={className} />;
  }
  return <Money value={amount} currency="IRR" className={className} />;
}
