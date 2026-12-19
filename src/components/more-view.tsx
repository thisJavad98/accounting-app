"use client";

import { v2 } from "@/lib/v2-copy";
import { AppLink } from "./app-link";
import { useStore } from "./store";

export function MoreView() {
  const { settings } = useStore();
  const words = v2[settings.locale];
  const links = [
    { href: "/app/day", label: words.day },
    { href: "/app/month", label: words.month },
    { href: "/app/reports/savings", label: words.assets },
    { href: "/app/reports/prices", label: settings.locale === "fa" ? "قیمت‌ها" : "Prices" },
    { href: "/app/tags", label: words.tags },
    { href: "/app/settings/categories", label: words.categories },
    { href: "/app/settings", label: words.settings },
    { href: "/app/settings/sms-ios", label: settings.locale === "fa" ? "میان‌بر پیامک" : "SMS shortcut" },
  ] as const;
  return (
    <div className="flex flex-col gap-3 px-4 py-5">
      <h1 className="text-2xl font-bold">{words.more}</h1>
      {links.map((link) => (
        <AppLink key={link.href} href={link.href} className="rounded-2xl border border-line bg-surface px-4 py-4 font-semibold">
          {link.label}
        </AppLink>
      ))}
    </div>
  );
}
