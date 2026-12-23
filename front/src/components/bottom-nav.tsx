"use client";

import { CalendarDots, GearSix, Plus, UsersThree, Vault, type Icon } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { AppLink } from "./app-link";
import { PoweredByCredit } from "./powered-by-footer";
import { useStore } from "./store";

type NavHref = "/app" | "/app/dong" | "/app/reports/savings" | "/app/settings";

const tourTargets: Partial<Record<NavHref, string>> = {
  "/app": "day",
  "/app/dong": "dong",
  "/app/reports/savings": "savings",
  "/app/settings": "settings",
};

function isSavingsPath(pathname: string): boolean {
  return (
    pathname === "/app/reports/savings" ||
    pathname.startsWith("/app/reports/savings/") ||
    pathname === "/app/reports/prices" ||
    pathname.startsWith("/app/reports/prices/")
  );
}

function isSettingsPath(pathname: string): boolean {
  if (pathname === "/app/settings" || pathname.startsWith("/app/settings/")) return true;
  if (pathname === "/app/categories" || pathname.startsWith("/app/categories/")) return true;
  if (pathname === "/app/month") return true;
  if (isSavingsPath(pathname)) return false;
  return pathname === "/app/reports" || pathname.startsWith("/app/reports/");
}

function isNavActive(pathname: string, href: NavHref): boolean {
  if (href === "/app") return pathname === "/app";
  if (href === "/app/dong") {
    return pathname === "/app/dong" || pathname.startsWith("/app/dong/") || pathname === "/app/login" || pathname === "/app/signup" || pathname === "/app/profile";
  }
  if (href === "/app/reports/savings") return isSavingsPath(pathname);
  if (href === "/app/settings") return isSettingsPath(pathname);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav() {
  const { t, openSheet } = useStore();
  const pathname = usePathname();

  const items: { href: NavHref; label: string; icon: Icon }[] = [
    { href: "/app", label: t.nav.day, icon: CalendarDots },
    { href: "/app/reports/savings", label: t.nav.portfolio, icon: Vault },
    { href: "/app/dong", label: t.nav.dong, icon: UsersThree },
    { href: "/app/settings", label: t.nav.settings, icon: GearSix },
  ];

  function renderItem({ href, label, icon: Glyph }: { href: NavHref; label: string; icon: Icon }) {
    const active = isNavActive(pathname, href);
    return (
      <li key={href} className="min-w-0">
        <AppLink
          href={href}
          data-tour-target={tourTargets[href]}
          aria-current={active ? "page" : undefined}
          className={`flex h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium leading-none whitespace-nowrap transition-colors min-[360px]:text-[11px] min-[400px]:text-xs ${
            active ? "text-brand-ink" : "text-muted"
          }`}
        >
          <Glyph size={24} weight={active ? "fill" : "regular"} aria-hidden />
          {label}
        </AppLink>
      </li>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px]">
      <div className="pointer-events-auto overflow-visible border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <nav aria-label={t.appName}>
          <ul className="grid grid-cols-5 items-end overflow-visible">
            {items.slice(0, 2).map(renderItem)}
            <li className="flex min-w-0 justify-center overflow-visible">
              <button
                type="button"
                data-tour-target="add"
                onClick={() => openSheet({ type: "add" })}
                className="flex h-16 w-full flex-col items-center justify-end gap-1 overflow-visible pb-2 text-[10px] font-medium leading-none text-brand-ink min-[360px]:text-[11px] min-[400px]:text-xs"
              >
                <span className="-mt-6 inline-flex size-14 items-center justify-center rounded-full bg-brand text-on-brand shadow-[0_10px_30px_-10px_rgb(230_83_30/0.45)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.97]">
                  <Plus size={24} weight="bold" aria-hidden />
                </span>
                {t.nav.add}
              </button>
            </li>
            {items.slice(2).map(renderItem)}
          </ul>
        </nav>
        <PoweredByCredit className="border-t border-line/60 px-3 py-1.5" />
      </div>
    </div>
  );
}
