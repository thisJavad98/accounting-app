"use client";

import { ArrowLeft, Check, Clock, Receipt, UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { OrgErrorCard, OrgLoading, OrgPublicHeader, useOrgT } from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { formatNumber } from "@/lib/format";
import { orgFetch, readMemberToken, saveMemberToken } from "@/lib/org-api";
import { formatOrgDate, formatToman } from "@/lib/org-config";
import type { OrgInvite } from "@/lib/org-types";

export function OrgJoinView() {
  const params = useParams();
  const token = String(params.token ?? "");
  const { locale, copy } = useOrgT();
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
  const [existingToken, setExistingToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setInvalid(false);
    setOffline(false);
    try {
      const data = await orgFetch(`/invites/${encodeURIComponent(token)}`);
      setInvite(data.invite);
      setExistingToken(readMemberToken(data.invite.groupId));
    } catch (err) {
      if (err instanceof DongApiError && err.status === 0) setOffline(true);
      else setInvalid(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function join(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2 || trimmed.length > 40) {
      setNameError(c.nameError);
      return;
    }
    setNameError("");
    setJoinError("");
    setJoining(true);
    try {
      const data = await orgFetch(`/invites/${encodeURIComponent(token)}/join`, {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      saveMemberToken(data.groupId, data.memberToken);
      router.replace(`/org/view/${data.groupId}`);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "group_full") setJoinError(c.groupFull);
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
      <OrgPublicHeader locale={locale} copy={copy} backHref="/sazmani" backLabel={c.backHome} />
      <main className="mx-auto flex max-w-lg flex-col gap-5 px-4 py-8 sm:px-6 sm:py-12">
        {loading ? (
          <OrgLoading label={copy.common.loading} />
        ) : offline ? (
          <OrgErrorCard message={c.offline} retryLabel={copy.common.retry} onRetry={() => void load()} />
        ) : invalid || !invite ? (
          <OrgErrorCard message={c.invalidBody}>
            <h1 className="text-xl font-black tracking-tight">{c.invalidTitle}</h1>
            <Link href="/sazmani" className="inline-flex h-11 items-center rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text">
              {c.backHome}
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

            {existingToken && (
              <Link
                href={`/org/view/${invite.groupId}`}
                className="inline-flex h-13 items-center justify-center gap-2 rounded-full bg-button-primary px-6 text-base font-bold text-button-primary-text"
              >
                <Check size={18} weight="bold" aria-hidden />
                {c.enterExisting}
              </Link>
            )}

            <form onSubmit={(event) => void join(event)} className="flex min-w-0 flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-1.5">
                <h2 className="text-lg font-black tracking-tight">{c.joinTitle}</h2>
                <p className="text-sm leading-relaxed text-muted">{c.joinBody}</p>
              </div>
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
              {joinError && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{joinError}</p>}
              <button className={primaryButton} type="submit" disabled={joining}>
                {joining ? c.joining : c.join}
                {!joining && <ArrowLeft size={18} className="ltr:-scale-x-100" aria-hidden />}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
