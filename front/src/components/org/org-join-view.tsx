"use client";

import { ArrowLeft, Clock, Receipt, UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { OrgErrorCard, OrgLoading } from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { useAuth } from "@/components/auth-provider";
import { DongApiError, dongFetch } from "@/lib/dong-api";
import { formatNumber } from "@/lib/format";
import { useStore } from "@/components/store";
import { orgCopy } from "@/lib/org-copy";
import { listPlusGroups, orgFetch, saveMemberToken } from "@/lib/org-api";
import { formatOrgDate, formatToman } from "@/lib/org-config";
import type { OrgInvite } from "@/lib/org-types";

export function OrgJoinView() {
  const params = useParams();
  const token = String(params.token ?? "");
  const { t, settings: { locale } } = useStore();
  const { user, ready, refresh } = useAuth();
  const copy = orgCopy[locale];
  const c = copy.panel.join;
  const router = useRouter();
  const [invite, setInvite] = useState<OrgInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [invalid, setInvalid] = useState(false);
  const [offline, setOffline] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const { invite } = await orgFetch(`/invites/${encodeURIComponent(token)}`);
        const memberships = await listPlusGroups(invite.groupId);
        if (!alive) return;
        if (memberships.some((group) => group.id === invite.groupId)) {
          router.replace(`/app/dong/plus/${invite.groupId}`);
          return;
        }
        setInvite(invite);
      } catch (err) {
        if (!alive) return;
        if (err instanceof DongApiError && err.status === 404) setInvalid(true);
        else setOffline(true);
      }
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, [token, attempt, router]);

  function retry() {
    setLoading(true);
    setOffline(false);
    setAttempt((value) => value + 1);
  }

  async function join(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (!ready || joining) return;
    if (!user && (trimmed.length < 2 || trimmed.length > 40)) {
      setNameError(c.nameError);
      return;
    }
    setNameError("");
    setJoinError("");
    setJoining(true);
    try {
      const data = await dongFetch(`/org/invites/${encodeURIComponent(token)}/join`, {
        method: "POST",
        body: JSON.stringify(user ? {} : { name: trimmed }),
      });
      saveMemberToken(data.groupId, data.memberToken);
      router.replace(`/app/dong/plus/${data.groupId}`);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "login_required") await refresh();
      else if (code === "group_full") setJoinError(c.groupFull);
      else if (code === "invalid_input") setNameError(c.nameError);
      else if (code === "not_found") setInvalid(true);
      else if (code === "rate_limited") setJoinError(copy.auth.errors.rate_limited);
      else setJoinError(c.joinFailed);
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
      <Link href="/app/dong" className="inline-flex min-h-14 items-center gap-2 px-4 pt-[env(safe-area-inset-top)] text-sm font-bold text-brand-ink">
        <ArrowLeft size={18} className="rtl:rotate-180" aria-hidden />
        {t.dong.title}
      </Link>
      <div className="flex flex-col gap-5 px-4 pt-3">
        {loading || !ready ? (
          <OrgLoading label={copy.common.loading} />
        ) : offline ? (
          <OrgErrorCard message={c.offline} retryLabel={copy.common.retry} onRetry={retry} />
        ) : invalid || !invite ? (
          <OrgErrorCard message={c.invalidBody}>
            <h1 className="text-xl font-black tracking-tight">{c.invalidTitle}</h1>
            <Link href="/app/dong" className="inline-flex h-11 items-center rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text">
              {t.dong.backToDong}
            </Link>
          </OrgErrorCard>
        ) : (
          <>
            <section className="flex min-w-0 flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-1">
                <p className="break-words text-sm font-bold text-brand-ink">{c.from(invite.cafeName)}</p>
                <h1 className="break-words text-2xl font-black leading-tight tracking-tight sm:text-3xl">{invite.groupName}</h1>
              </div>
              <div className="rounded-2xl bg-sunken p-4">
                <p className="text-xs font-semibold text-muted">{c.totalLabel}</p>
                <p className="mt-1 break-words text-2xl font-black tabular-nums tracking-tight sm:text-3xl">
                  {invite.totalRial > 0 ? `${formatToman(invite.totalRial, locale)} ${copy.common.toman}` : copy.panel.member.totalUnset}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Receipt size={15} aria-hidden />
                  {c.receiptCount(formatNumber(invite.receiptCount, locale, 0))}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UsersThree size={15} aria-hidden />
                  {c.memberCount(formatNumber(invite.memberCount, locale, 0))}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={15} aria-hidden />
                  {formatOrgDate(invite.createdAt, locale)}
                </span>
              </div>
              <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-xs leading-relaxed text-muted">{c.receiptsHidden}</p>
            </section>

            <form onSubmit={(event) => void join(event)} className="flex min-w-0 flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-1.5">
                <h2 className="text-lg font-black tracking-tight">{c.joinTitle}</h2>
                <p className="text-sm leading-relaxed text-muted">{user ? c.joinAs(user.nickname) : c.joinBody}</p>
              </div>
              {!user && (
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {c.nameLabel}
                  <input
                    className={inputClass}
                    autoComplete="name"
                    maxLength={40}
                    value={name}
                    disabled={joining}
                    placeholder={c.namePlaceholder}
                    aria-invalid={Boolean(nameError)}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <span className="text-xs font-normal leading-relaxed text-muted">{c.nameHelper}</span>
                  {nameError && <span className="text-sm font-medium text-danger">{nameError}</span>}
                </label>
              )}
              {joinError && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{joinError}</p>}
              <button className={primaryButton} type="submit" disabled={joining}>
                {joining ? c.joining : c.join}
                {!joining && <ArrowLeft size={18} className="ltr:-scale-x-100" aria-hidden />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
