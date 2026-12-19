"use client";

import { v2 } from "@/lib/v2-copy";
import { AppLink } from "./app-link";
import { useStore } from "./store";

export function PlannerView() {
  const { settings } = useStore();
  const words = v2[settings.locale];
  const links = [
    { href: "/app/accounts", label: words.accounts },
    { href: "/app/budgets", label: words.budgets },
    { href: "/app/goals", label: words.goals },
    { href: "/app/reports", label: words.reports },
  ] as const;
  return (
    <div className="flex flex-col gap-3 px-4 py-5">
      <h1 className="text-2xl font-bold">{words.plan}</h1>
      {links.map((link) => (
        <AppLink key={link.href} href={link.href} className="rounded-2xl border border-line bg-surface px-4 py-4 font-semibold">
          {link.label}
        </AppLink>
      ))}
    </div>
  );
}
