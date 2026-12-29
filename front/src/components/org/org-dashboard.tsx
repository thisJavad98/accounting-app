"use client";

import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Plus,
  QrCode,
  Receipt,
  UsersThree,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { OrgErrorCard, OrgLoading, OrgPageShell, OrgPanelHeader, useOrgT } from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { digitsOnly, formatCardDisplay, formatCardInput } from "@/lib/dong-money";
import { formatAmountInput, formatNumber } from "@/lib/format";
import { orgFetch } from "@/lib/org-api";
import { formatOrgDate, formatToman, parseTomanInput, tomanToRial } from "@/lib/org-config";
import type { OrgAccount, OrgGroup } from "@/lib/org-types";

export function OrgDashboard() {
  const { locale, copy } = useOrgT();
  const c = copy.panel;
  const router = useRouter();
  const [account, setAccount] = useState<OrgAccount | null>(null);
  const [groups, setGroups] = useState<OrgGroup[] | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [groupName, setGroupName] = useState("");
  const [totalText, setTotalText] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [notice, setNotice] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [cafeName, setCafeName] = useState("");
  const [cardText, setCardText] = useState("");
  const [savingCafe, setSavingCafe] = useState(false);
  const [cafeError, setCafeError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const data = await orgFetch("/groups");
      setAccount(data.account);
      setCafeName(data.account.cafeName);
      setCardText(data.account.cardNumber ? formatCardInput(data.account.cardNumber, locale) : "");
      setGroups(data.groups);
      setError("");
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace("/plus/login");
        return;
      }
      if (err instanceof DongApiError && err.code === "blocked") {
        setError(copy.auth.errors.blocked);
        return;
      }
      setLoadError(c.dashboard.loadError);
    }
  }, [c.dashboard.loadError, copy.auth.errors.blocked, locale, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const limitReached = useMemo(() => {
    if (!account) return false;
    const limit = account.usage.limit;
    return limit !== null && account.usage.groups >= limit;
  }, [account]);

  async function logout() {
    setLoggingOut(true);
    try {
      await orgFetch("/auth/logout", { method: "POST" });
    } catch {
      // Leave the page even when the session already expired.
    }
    router.replace("/plus");
  }

  async function createGroup(event: React.FormEvent) {
    event.preventDefault();
    if (!account || limitReached) return;
    const toman = totalText.trim() ? parseTomanInput(totalText) : 0;
    if (toman === null) {
      setCreateError(copy.auth.errors.invalid_input);
      return;
    }
    const trimmed = groupName.trim();
    if (trimmed && (trimmed.length < 2 || trimmed.length > 60)) {
      setCreateError(copy.auth.errors.invalid_input);
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const data = await orgFetch("/groups", {
        method: "POST",
        body: JSON.stringify({ name: trimmed, totalRial: tomanToRial(toman) }),
      });
      setGroups((current) => [data.group, ...(current ?? [])]);
      setAccount((current) =>
        current ? { ...current, usage: { ...current.usage, groups: current.usage.groups + 1 } } : current,
      );
      setGroupName("");
      setTotalText("");
      router.push(`/plus/groups/${data.group.id}`);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "group_limit") setCreateError(c.dashboard.limitReached);
      else if (code === "invalid_input" || code === "invalid_amount") setCreateError(copy.auth.errors.invalid_input);
      else setCreateError(copy.auth.errors.request_failed);
    } finally {
      setCreating(false);
    }
  }

  async function saveCafeName(event: React.FormEvent) {
    event.preventDefault();
    const value = cafeName.trim().replace(/\s+/g, " ");
    if (value.length < 2 || value.length > 60) {
      setCafeError(copy.auth.fieldErrors.cafeName);
      return;
    }
    const cardDigits = digitsOnly(cardText);
    if (cardDigits.length > 0 && cardDigits.length !== 16) {
      setCafeError(c.dashboard.cardError);
      return;
    }
    setSavingCafe(true);
    setCafeError("");
    try {
      const data = await orgFetch("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ cafeName: value, cardNumber: cardDigits }),
      });
      setAccount((current) => (current ? { ...current, ...data.account } : current));
      setCafeName(data.account.cafeName);
      setCardText(data.account.cardNumber ? formatCardInput(data.account.cardNumber, locale) : "");
      setNotice(c.dashboard.savedName);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      setCafeError(code === "invalid_input" ? c.dashboard.cardError : copy.auth.errors.request_failed);
    } finally {
      setSavingCafe(false);
    }
  }

  async function copyLink(group: OrgGroup) {
    const link = `${window.location.origin}${group.invitePath}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const input = document.createElement("textarea");
      input.value = link;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setNotice(c.dashboard.linkCopied);
  }

  if (error) {
    return (
      <OrgPageShell>
        <div className="pt-10">
          <OrgErrorCard message={error} />
        </div>
      </OrgPageShell>
    );
  }

  if (!account || !groups) {
    return (
      <OrgPageShell>
        {loadError ? <div className="pt-10"><OrgErrorCard message={loadError} retryLabel={copy.common.retry} onRetry={() => void load()} /></div> : <div className="pt-10"><OrgLoading label={copy.common.loading} /></div>}
      </OrgPageShell>
    );
  }

  const plan = copy.plans[account.plan];
  const limit = account.usage.limit;
  const used = account.usage.groups;
  const progress = limit === null ? 100 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  const expiry = account.planExpiresAt ? formatOrgDate(account.planExpiresAt, locale) : c.dashboard.permanent;

  return (
    <OrgPageShell wide>
      <OrgPanelHeader
        locale={locale}
        copy={c}
        account={account}
        active="groups"
        loggingOut={loggingOut}
        onLogout={() => void logout()}
      />

      <main className="flex flex-col gap-5 pt-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{c.dashboard.title}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">{c.dashboard.subtitle}</p>
        </div>

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-xs font-bold text-muted">{c.dashboard.planLabel}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xl font-black tracking-tight">{plan.name}</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-1 text-xs font-semibold text-muted">
                    <Clock size={14} aria-hidden />
                    {expiry}
                  </span>
                </div>
              </div>
              <Link href="/plus/plan" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-button-secondary px-4 text-sm font-semibold text-button-secondary-text">
                {c.dashboard.managePlan}
                <ArrowLeft size={16} className="ltr:-scale-x-100" aria-hidden />
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm font-semibold">
                <span>{plan.limit}</span>
                <span className="tabular-nums text-muted">
                  {c.dashboard.usage(formatNumber(used, locale, 0), limit === null ? null : formatNumber(limit, locale, 0))}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${limitReached ? "bg-danger" : "bg-brand"}`}
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          <form onSubmit={(event) => void saveCafeName(event)} className="flex min-w-0 flex-col gap-3 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {c.dashboard.editCafe}
              <input
                className={inputClass}
                value={cafeName}
                disabled={savingCafe}
                aria-invalid={Boolean(cafeError)}
                onChange={(event) => {
                  setCafeName(event.target.value);
                  setCafeError("");
                }}
              />
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {c.dashboard.cardLabel}
              <input
                className={inputClass}
                inputMode="numeric"
                dir="ltr"
                value={cardText}
                placeholder={formatCardDisplay("0000000000000000", locale)}
                disabled={savingCafe}
                aria-invalid={Boolean(cafeError)}
                onChange={(event) => {
                  setCardText(formatCardInput(event.target.value, locale));
                  setCafeError("");
                }}
              />
              <span className="text-xs font-normal leading-relaxed text-muted">{c.dashboard.cardHelper}</span>
            </label>
            {cafeError && <p className="text-sm font-medium text-danger" role="alert">{cafeError}</p>}
            <button
              type="submit"
              disabled={savingCafe}
              className="inline-flex h-11 items-center justify-center self-start rounded-full bg-button-secondary px-5 text-sm font-semibold text-button-secondary-text disabled:opacity-50"
            >
              {savingCafe ? copy.common.saving : c.dashboard.saveCafe}
            </button>
          </form>
        </section>

        {notice && (
          <p className="fixed inset-x-4 bottom-6 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-lg" role="status">
            <Check size={17} weight="bold" className="text-brand" aria-hidden />
            {notice}
          </p>
        )}

        <section className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <form onSubmit={(event) => void createGroup(event)} className="flex h-fit min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
                <Plus size={20} weight="bold" aria-hidden />
              </span>
              <h2 className="text-lg font-black tracking-tight">{c.dashboard.createTitle}</h2>
            </div>
            {limitReached ? (
              <div className="flex flex-col items-start gap-3 rounded-2xl bg-sunken p-4">
                <p className="text-sm leading-relaxed text-muted">{c.dashboard.limitReached}</p>
                <Link href="/plus/plan" className="inline-flex h-10 items-center rounded-full bg-button-primary px-4 text-sm font-bold text-button-primary-text">
                  {c.dashboard.managePlan}
                </Link>
              </div>
            ) : (
              <>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {c.dashboard.groupName}
                  <input
                    className={inputClass}
                    value={groupName}
                    disabled={creating}
                    placeholder={account.cafeName}
                    maxLength={60}
                    onChange={(event) => setGroupName(event.target.value)}
                  />
                  <span className="text-xs font-normal leading-relaxed text-muted">{c.dashboard.groupNameHelper}</span>
                </label>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {c.dashboard.total}
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    dir="ltr"
                    value={totalText}
                    disabled={creating}
                    placeholder="0"
                    onChange={(event) => setTotalText(formatAmountInput(event.target.value, locale, 0))}
                  />
                  <span className="text-xs font-normal leading-relaxed text-muted">{c.dashboard.totalHelper}</span>
                </label>
                {createError && <p className="text-sm font-medium text-danger" role="alert">{createError}</p>}
                <button className={primaryButton} type="submit" disabled={creating}>
                  {creating ? c.dashboard.creating : c.dashboard.create}
                </button>
              </>
            )}
          </form>

          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black tracking-tight">{c.dashboard.listTitle}</h2>
              <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(groups.length, locale, 0)}
              </span>
            </div>
            {groups.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-[24px] border border-dashed border-line bg-surface px-6 py-12 text-center">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-sunken text-brand-ink">
                  <QrCode size={26} weight="duotone" aria-hidden />
                </span>
                <h3 className="text-base font-black">{c.dashboard.emptyTitle}</h3>
                <p className="max-w-sm text-sm leading-relaxed text-muted">{c.dashboard.emptyBody}</p>
              </div>
            ) : (
              groups.map((group) => (
                <article key={group.id} className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
                        <QrCode size={22} weight="duotone" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-black tracking-tight">{group.name}</h3>
                        <p className="mt-0.5 text-sm font-semibold tabular-nums text-muted">
                          {group.totalRial > 0 ? `${formatToman(group.totalRial, locale)} ${copy.common.toman}` : c.dashboard.totalUnset}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/plus/groups/${group.id}`}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-button-secondary px-4 text-sm font-semibold text-button-secondary-text"
                    >
                      {c.dashboard.open}
                      <ArrowLeft size={15} className="ltr:-scale-x-100" aria-hidden />
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Receipt size={15} aria-hidden />
                      {c.dashboard.receiptsCount(formatNumber(group.receiptCount, locale, 0))}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UsersThree size={15} aria-hidden />
                      {c.dashboard.membersCount(formatNumber(group.memberCount, locale, 0))}
                    </span>
                    <span>{formatOrgDate(group.createdAt, locale)}</span>
                    <button
                      type="button"
                      onClick={() => void copyLink(group)}
                      className="ms-auto inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-brand-ink transition-colors hover:bg-brand-soft"
                    >
                      <Copy size={15} aria-hidden />
                      {c.dashboard.copyLink}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </main>
    </OrgPageShell>
  );
}
