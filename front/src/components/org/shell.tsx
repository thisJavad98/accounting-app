"use client";

import { Check, Copy, Translate } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { orgCopy } from "@/lib/org-copy";
import { useOrgLocale } from "@/lib/org-locale";
import type { OrgAccount } from "@/lib/org-types";
import type { Locale } from "@/lib/types";
import { LogoWordmark } from "../logo";

export function setOrgLocale(locale: Locale) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `dk_lang=${locale}; Path=/; Max-Age=${60 * 60 * 24 * 400}; SameSite=Lax${secure}`;
  const root = document.documentElement;
  root.lang = locale;
  root.dir = locale === "fa" ? "rtl" : "ltr";
  window.dispatchEvent(new Event("dakhl:locale"));
}

export function useOrgT() {
  const locale = useOrgLocale();
  return { locale, copy: orgCopy[locale] };
}

export function OrgLocaleToggle({ locale }: { locale: Locale }) {
  const label = locale === "fa" ? "English" : "فارسی";
  return (
    <button
      type="button"
      onClick={() => setOrgLocale(locale === "fa" ? "en" : "fa")}
      lang={locale === "fa" ? "en" : "fa"}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted transition-colors hover:bg-sunken hover:text-ink"
    >
      <Translate size={18} aria-hidden />
      <span className="hidden min-[360px]:inline">{label}</span>
    </button>
  );
}

export function OrgPublicHeader({ locale, copy, backHref, backLabel }: { locale: Locale; copy: { brand: string }; backHref?: string; backLabel?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/85 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/plus" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg" aria-label={copy.brand}>
          <LogoWordmark height={28} alt="" tone="orange" />
          <span className="hidden rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-bold text-brand-ink sm:inline">{copy.brand}</span>
        </Link>
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          {backHref && backLabel && (
            <Link href={backHref} className="inline-flex h-10 min-w-0 items-center rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-sunken hover:text-ink sm:px-3">
              <span className="truncate">{backLabel}</span>
            </Link>
          )}
          <OrgLocaleToggle locale={locale} />
        </div>
      </nav>
    </header>
  );
}

export function OrgPanelHeader({
  locale,
  copy,
  account,
  active,
  loggingOut,
  onLogout,
}: {
  locale: Locale;
  copy: { title: string; navGroups: string; navPlan: string; logout: string; loggingOut: string };
  account: OrgAccount;
  active: "groups" | "plan";
  loggingOut?: boolean;
  onLogout: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/90 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6">
        <Link href="/plus/panel" className="inline-flex shrink-0 items-center gap-2" aria-label={copy.title}>
          <LogoWordmark height={26} alt="" tone="orange" />
          <span className="hidden text-sm font-bold text-muted sm:inline">{copy.title}</span>
        </Link>
        <div className="order-3 flex w-full items-center gap-1 sm:order-none sm:ms-4 sm:w-auto">
          <Link
            href="/plus/panel"
            aria-current={active === "groups" ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
              active === "groups" ? "bg-brand text-on-brand" : "text-muted hover:bg-sunken hover:text-ink"
            }`}
          >
            {copy.navGroups}
          </Link>
          <Link
            href="/plus/plan"
            aria-current={active === "plan" ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors ${
              active === "plan" ? "bg-brand text-on-brand" : "text-muted hover:bg-sunken hover:text-ink"
            }`}
          >
            {copy.navPlan}
          </Link>
        </div>
        <div className="ms-auto flex min-w-0 items-center gap-1.5">
          <span className="hidden max-w-36 truncate rounded-full bg-sunken px-3 py-1.5 text-xs font-semibold text-ink md:inline">{account.cafeName}</span>
          <OrgLocaleToggle locale={locale} />
          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-sunken px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-line disabled:opacity-50"
          >
            {loggingOut ? copy.loggingOut : copy.logout}
          </button>
        </div>
      </nav>
    </header>
  );
}

export function OrgPageShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
      <div className={`mx-auto flex w-full flex-col ${wide ? "max-w-6xl" : "max-w-5xl"} px-4 pb-20 sm:px-6`}>{children}</div>
    </div>
  );
}

export function OrgLoading({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[24px] bg-surface px-6 py-14 text-center" role="status">
      <span className="size-8 animate-spin rounded-full border-[3px] border-line border-t-brand motion-reduce:animate-none" aria-hidden />
      <p className="text-sm font-medium text-muted">{label}</p>
    </div>
  );
}

export function OrgErrorCard({ message, retryLabel, onRetry, children }: { message: string; retryLabel?: string; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[24px] bg-surface p-6">
      <p className="text-sm font-semibold text-danger" role="alert">{message}</p>
      {children}
      {retryLabel && onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex h-11 items-center justify-center rounded-full bg-button-secondary px-5 text-sm font-semibold text-button-secondary-text">
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function CopyButton({
  value,
  label,
  copiedLabel,
  className = "",
}: {
  value: string;
  label: string;
  copiedLabel: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement("textarea");
      input.value = value;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      className={
        className ||
        "inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text transition-transform active:scale-[0.98]"
      }
    >
      {copied ? <Check size={18} weight="bold" aria-hidden /> : <Copy size={18} aria-hidden />}
      {copied ? copiedLabel : label}
    </button>
  );
}

export function SectionTitle({ eyebrow, title, body }: { eyebrow?: string; title: string; body?: string }) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      {eyebrow && <p className="text-sm font-bold text-brand-ink">{eyebrow}</p>}
      <h2 className="text-2xl font-black leading-tight tracking-tight text-balance sm:text-3xl">{title}</h2>
      {body && <p className="text-base leading-relaxed text-muted">{body}</p>}
    </div>
  );
}
