"use client";

import { MagnifyingGlass } from "@phosphor-icons/react";
import { AppLink } from "./app-link";
import { useStore } from "./store";

export function TransactionSearchLink() {
  const { settings } = useStore();
  const label = settings.locale === "fa" ? "جست‌وجوی تراکنش‌ها" : "Search transactions";
  return (
    <AppLink
      href="/app/transactions"
      aria-label={label}
      title={label}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand"
    >
      <MagnifyingGlass size={21} weight="bold" aria-hidden />
    </AppLink>
  );
}
