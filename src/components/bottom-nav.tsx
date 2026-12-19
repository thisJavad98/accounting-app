"use client";

import { DotsThree, House, ListBullets, Plus, Wallet, type Icon } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { AppLink } from "./app-link";
import { PoweredByCredit } from "./powered-by-footer";
import { useStore } from "./store";

type NavHref = "/app" | "/app/transactions" | "/app/plan" | "/app/more";

function isNavActive(pathname: string, href: NavHref): boolean {
  if (href === "/app") return pathname === "/app" || pathname === "/app/day" || pathname === "/app/month";
  if (href === "/app/plan") {
    return pathname.startsWith("/app/plan") || pathname.startsWith("/app/accounts") || pathname.startsWith("/app/budgets") ||
      pathname.startsWith("/app/goals") || pathname.startsWith("/app/reports");
  }
  if (href === "/app/more") {
    return pathname.startsWith("/app/more") || pathname.startsWith("/app/settings") || pathname.startsWith("/app/tags");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav() {
  const { t, openSheet } = useStore();
  const pathname = usePathname();
  const items: { href: NavHref; label: string; icon: Icon; tour?: string }[] = [
    { href: "/app", label: t.nav.home, icon: House, tour: "day" },
    { href: "/app/transactions", label: t.nav.transactions, icon: ListBullets },
    { href: "/app/plan", label: t.nav.plan, icon: Wallet, tour: "reports" },
    { href: "/app/more", label: t.nav.more, icon: DotsThree, tour: "savings" },
  ];

  return (
    <>
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 border-e border-line bg-surface p-4 md:flex md:flex-col">
        <p className="mb-6 text-lg font-bold">{t.appName}</p>
        <nav className="flex flex-1 flex-col gap-1" aria-label={t.appName}>
          {items.map(({ href, label, icon: Glyph }) => (
            <AppLink key={href} href={href} className={`rounded-xl px-3 py-3 font-medium ${isNavActive(pathname, href) ? "bg-brand-soft text-brand-ink" : "text-muted"}`}>
              <span className="inline-flex items-center gap-2"><Glyph size={20} />{label}</span>
            </AppLink>
          ))}
        </nav>
        <button type="button" data-tour-target="add" aria-label={t.nav.add} onClick={() => openSheet({ type: "add" })} className="mt-4 inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand font-semibold text-on-brand">
          <Plus size={18} weight="bold" />{t.nav.create}
        </button>
      </aside>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px] md:hidden">
        <div className="pointer-events-auto border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
          <nav aria-label={t.appName}>
            <ul className="grid grid-cols-5">
              {items.slice(0, 2).map(({ href, label, icon: Glyph, tour }) => {
                const active = isNavActive(pathname, href);
                return (
                  <li key={href}>
                    <AppLink href={href} data-tour-target={tour} aria-current={active ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-brand" : "text-muted"}`}>
                      <Glyph size={22} weight={active ? "fill" : "regular"} aria-hidden />
                      {label}
                    </AppLink>
                  </li>
                );
              })}
              <li className="flex items-center justify-center">
                <button type="button" data-tour-target="add" onClick={() => openSheet({ type: "add" })} className="inline-flex size-14 items-center justify-center rounded-full bg-brand text-on-brand" aria-label={t.nav.add}>
                  <Plus size={22} weight="bold" />
                </button>
              </li>
              {items.slice(2).map(({ href, label, icon: Glyph, tour }) => {
                const active = isNavActive(pathname, href);
                return (
                  <li key={href}>
                    <AppLink href={href} data-tour-target={tour} aria-current={active ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-brand" : "text-muted"}`}>
                      <Glyph size={22} weight={active ? "fill" : "regular"} aria-hidden />
                      {label}
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          </nav>
          <PoweredByCredit className="border-t border-line/60 px-3 py-1.5" />
        </div>
      </div>
    </>
  );
}
