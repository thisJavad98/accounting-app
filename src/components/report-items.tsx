"use client";

import { useState } from "react";
import type { Transaction } from "@/lib/types";
import { useStore } from "./store";
import { secondaryButton } from "./ui";

const PAGE_SIZE = 50;

export function ReportItems({ count, children }: { count: number; children: (limit: number) => React.ReactNode }) {
  const { settings } = useStore();
  const [limit, setLimit] = useState(PAGE_SIZE);
  return (
    <>
      {children(limit)}
      {count > limit && (
        <button type="button" className={`${secondaryButton} h-10 text-sm`} onClick={() => setLimit((current) => current + PAGE_SIZE)}>
          {settings.locale === "fa" ? "نمایش موارد بیشتر" : "Show more entries"}
        </button>
      )}
    </>
  );
}

export function previewDays(groups: ReadonlyMap<string, Transaction[]>, limit: number) {
  const visible: [string, Transaction[]][] = [];
  let remaining = limit;
  for (const [day, entries] of groups) {
    visible.push([day, entries.slice(0, remaining)]);
    remaining -= entries.length;
    if (remaining <= 0) break;
  }
  return visible;
}
