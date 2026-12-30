"use client";

import { CalendarDots, GearSix, Plus, UsersThree, Vault, type Icon } from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { DONG_UNREAD_EVENT, dongFetch } from "@/lib/dong-api";
import { formatNumber } from "@/lib/format";
import { AppLink } from "./app-link";
import { needsTermsAcceptance } from "@/lib/terms";
import { useAuth } from "./auth-provider";
import { PoweredByCredit } from "./powered-by-footer";
import { SpendingAssistant } from "./spending-assistant";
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
  const { t, settings, openSheet } = useStore();
  const { user } = useAuth();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const locale = settings.locale;
  const shownUnread = user ? unread : 0;

  useEffect(() => {
    if (!user || needsTermsAcceptance(user)) return;
    let alive = true;
    const load = () => {
      void dongFetch("/rooms")
        .then((data) => {
          if (alive) setUnread(Number(data.unreadTotal ?? 0));
        })
        .catch(() => {
          if (alive) setUnread(0);
        });
    };
    load();
    const timer = window.setInterval(load, 8000);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener(DONG_UNREAD_EVENT, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(DONG_UNREAD_EVENT, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, pathname]);

  const items: { href: NavHref; label: string; icon: Icon }[] = [
    { href: "/app", label: t.nav.day, icon: CalendarDots },
    { href: "/app/reports/savings", label: t.nav.portfolio, icon: Vault },
    { href: "/app/dong", label: t.nav.dong, icon: UsersThree },
    { href: "/app/settings", label: t.nav.settings, icon: GearSix },
  ];

  function renderItem({ href, label, icon: Glyph }: { href: NavHref; label: string; icon: Icon }) {
    const active = isNavActive(pathname, href);
    const showUnread = href === "/app/dong" && shownUnread > 0;
    const unreadLabel = formatNumber(shownUnread, locale, 0);
    return (
      <li key={href} className="min-w-0">
        <AppLink
          href={href}
          data-tour-target={tourTargets[href]}
          aria-current={active ? "page" : undefined}
          aria-label={showUnread ? `${label}، ${t.dong.unreadAria(unreadLabel)}` : undefined}
          className={`flex h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium leading-none whitespace-nowrap transition-colors min-[360px]:text-[11px] min-[400px]:text-xs ${
            active ? "text-brand-ink" : "text-muted"
          }`}
        >
          <span className="relative">
            <Glyph size={24} weight={active ? "fill" : "regular"} aria-hidden />
            {showUnread && (
              <span className="absolute -top-1.5 -end-2 inline-flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
                {shownUnread > 99 ? `${formatNumber(99, locale, 0)}+` : unreadLabel}
              </span>
            )}
          </span>
          {label}
        </AppLink>
      </li>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[440px]">
      <SpendingAssistant />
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
