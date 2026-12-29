"use client";

import {
  ArrowLeft,
  ArrowsClockwise,
  CaretDown,
  ChatCircleText,
  Check,
  CreditCard,
  Megaphone,
  PaperPlaneTilt,
  Receipt,
  Tag,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AccountForm } from "@/components/auth-form";
import { useAuth } from "@/components/auth-provider";
import { DeferredImage } from "@/components/deferred-image";
import { CopyButton, OrgErrorCard, OrgLoading } from "@/components/org/shell";
import { useStore } from "@/components/store";
import { orgCopy } from "@/lib/org-copy";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { formatCardDisplay } from "@/lib/dong-money";
import { formatAmountInput, formatNumber } from "@/lib/format";
import { orgMemberFetch, orgReceiptFileUrl, readMemberToken } from "@/lib/org-api";
import { formatOrgDate, formatToman, parseTomanInput, rialToToman, tomanToRial } from "@/lib/org-config";
import type { OrgMemberGroup } from "@/lib/org-types";

function equalShares(totalRial: number, memberIds: string[]) {
  if (memberIds.length === 0) return [];
  const base = Math.floor(totalRial / memberIds.length);
  let remainder = totalRial - base * memberIds.length;
  return memberIds.map((id) => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return { id, amountRial: base + extra };
  });
}

export function OrgMemberView() {
  const params = useParams();
  const groupId = String(params.groupId ?? "");
  return <MemberGroup key={groupId} groupId={groupId} />;
}

function MemberGroup({ groupId }: { groupId: string }) {
  const { t, settings: { locale } } = useStore();
  const { ready, user, refresh: refreshAuth } = useAuth();
  const copy = orgCopy[locale];
  const m = copy.panel.member;
  const [token] = useState(() => readMemberToken(groupId));
  const [detail, setDetail] = useState<OrgMemberGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [noAccess, setNoAccess] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [mode, setMode] = useState<"equal" | "custom">("equal");
  const [customTexts, setCustomTexts] = useState<Record<string, string>>({});
  const [splitError, setSplitError] = useState("");
  const [splitting, setSplitting] = useState(false);
  const [paidBusy, setPaidBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [tab, setTab] = useState<"receipts" | "chat" | "members" | "split">("receipts");
  const [authMode, setAuthMode] = useState<"signup" | "login">("signup");
  const [chatBody, setChatBody] = useState("");
  const [chatError, setChatError] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const applyDetail = useCallback(
    (next: OrgMemberGroup) => {
      setDetail(next);
      const ids = next.members.map((member) => member.id);
      const equal = equalShares(next.group.totalRial, ids);
      const allAssigned = next.members.every((member) => member.amountRial !== null);
      const equalish =
        allAssigned && next.members.every((member, index) => Math.abs((member.amountRial ?? 0) - (equal[index]?.amountRial ?? 0)) <= 1);
      setMode(next.split && !equalish ? "custom" : "equal");
      setCustomTexts(
        Object.fromEntries(
          next.members.map((member) => [
            member.id,
            member.amountRial !== null ? formatAmountInput(String(rialToToman(member.amountRial)), locale, 0) : "",
          ]),
        ),
      );
    },
    [locale],
  );

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!token || !ready) return;
    let alive = true;
    void orgMemberFetch(groupId, token, "").then((data) => {
      if (alive) applyDetail(data);
    }).catch((err) => {
      if (!alive) return;
      if (err instanceof DongApiError && (err.status === 401 || err.status === 403)) setNoAccess(true);
      else if (err instanceof DongApiError && err.status === 404) setNotFound(true);
      else setError(m.loadError);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [groupId, token, ready, user?.id, user?.termsAccepted, attempt, applyDetail, m.loadError]);

  function refresh() {
    setLoading(true);
    setError("");
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  const computed = useMemo(() => {
    if (!detail) return null;
    const ids = detail.members.map((member) => member.id);
    const equal = equalShares(detail.group.totalRial, ids);
    const parsedCustom = detail.members.map((member) => {
      const raw = customTexts[member.id] ?? "";
      const toman = raw.trim() === "" ? 0 : parseTomanInput(raw);
      return { id: member.id, toman, rial: toman === null ? null : tomanToRial(toman) };
    });
    const invalidCustom = parsedCustom.some((share) => share.rial === null);
    const customRial = parsedCustom.reduce((sum, share) => sum + (share.rial ?? 0), 0);
    const remainingToman = Math.round((detail.group.totalRial - customRial) / 10);
    const equalMap = new Map(equal.map((share) => [share.id, share.amountRial]));
    return { equal, equalMap, parsedCustom, invalidCustom, customRial, remainingToman };
  }, [customTexts, detail]);

  async function submitSplit() {
    if (!detail || !token || !computed) return;
    if (detail.group.totalRial <= 0) {
      setSplitError(m.splitNeedsTotal);
      return;
    }
    setSplitError("");
    if (mode === "custom") {
      if (computed.invalidCustom) {
        setSplitError(m.invalidAmounts);
        return;
      }
      if (computed.customRial !== detail.group.totalRial) {
        setSplitError(m.shareMismatch);
        return;
      }
    }
    setSplitting(true);
    try {
      const body =
        mode === "equal"
          ? { mode: "equal" }
          : {
              mode: "custom",
              shares: computed.parsedCustom.map((share) => ({ memberId: share.id, amountRial: share.rial ?? 0 })),
            };
      const data = await orgMemberFetch(groupId, token, "/split", {
        method: "POST",
        body: JSON.stringify(body),
      });
      applyDetail(data);
      setNotice(m.splitSaved);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "share_mismatch") setSplitError(m.shareMismatch);
      else if (code === "invalid_share" || code === "invalid_amount") setSplitError(m.invalidAmounts);
      else setSplitError(copy.common.error);
    } finally {
      setSplitting(false);
    }
  }

  async function togglePaid(memberId: string, paid: boolean) {
    if (!token) return;
    setPaidBusy(memberId);
    try {
      const data = await orgMemberFetch(groupId, token, `/shares/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ paid }),
      });
      setDetail((current) =>
        current
          ? {
              ...current,
              members: current.members.map((member) =>
                member.id === memberId
                  ? { ...member, amountRial: data.share.amountRial, paid: data.share.paid, paidAt: data.share.paidAt }
                  : member,
              ),
            }
          : current,
      );
      setNotice(m.shareUpdated);
    } catch {
      setNotice(copy.common.error);
    } finally {
      setPaidBusy(null);
    }
  }

  async function sendChat(event: React.FormEvent) {
    event.preventDefault();
    if (!token || !user || sendingChat) return;
    const body = chatBody.trim();
    if (!body) {
      setChatError(m.chatRequired);
      return;
    }
    if (body.length > 500) {
      setChatError(m.chatTooLong);
      return;
    }
    setSendingChat(true);
    setChatError("");
    try {
      const data = await orgMemberFetch(groupId, token, "/chat", {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      setDetail((current) => (current ? { ...current, chat: [...(current.chat ?? []), data.message] } : current));
      setChatBody("");
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "login_required" || code === "terms_required") {
        await refreshAuth();
        return;
      }
      setChatError(code === "invalid_input" ? m.chatTooLong : m.chatError);
    } finally {
      setSendingChat(false);
    }
  }

  const topBar = (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-line/80 bg-bg/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-2 px-4">
        <Link href="/app/dong" className="inline-flex min-w-0 items-center gap-2 text-sm font-black text-ink">
          <ArrowLeft size={18} className="rtl:rotate-180" aria-hidden />
          <span className="truncate">{t.dong.title}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1">
          {token && detail && (
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-muted hover:bg-sunken hover:text-ink disabled:opacity-50"
            >
              <ArrowsClockwise size={16} className={loading ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
              <span>{m.refresh}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );

  if (!token || noAccess) {
    return (
      <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
        {topBar}
        <div className="mx-auto max-w-2xl px-4 py-10">
          <OrgErrorCard message={m.noTokenBody}>
            <h1 className="text-xl font-black tracking-tight">{m.noTokenTitle}</h1>
            <Link href="/app/dong" className="inline-flex h-11 items-center rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text">
              {t.dong.backToDong}
            </Link>
          </OrgErrorCard>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
        {topBar}
        <div className="mx-auto max-w-2xl px-4 py-10">
          <OrgErrorCard message={m.notFound}>
            <Link href="/app/dong" className="inline-flex h-11 items-center rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text">
              {t.dong.backToDong}
            </Link>
          </OrgErrorCard>
        </div>
      </div>
    );
  }

  if (loading && !detail) {
    return (
      <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
        {topBar}
        <div className="mx-auto max-w-2xl px-4 py-10">
          <OrgLoading label={copy.common.loading} />
        </div>
      </div>
    );
  }

  if (error && !detail) {
    return (
      <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
        {topBar}
        <div className="mx-auto max-w-2xl px-4 py-10">
          <OrgErrorCard message={error} retryLabel={copy.common.retry} onRetry={refresh} />
        </div>
      </div>
    );
  }

  if (!detail || !computed) return null;

  const me = detail.members.find((member) => member.id === detail.me.memberId);
  const totalSet = detail.group.totalRial > 0;
  const canSplit = mode === "equal" ? totalSet : totalSet && !computed.invalidCustom && computed.customRial === detail.group.totalRial;
  const remainingLabel = computed.invalidCustom
    ? m.invalidAmounts
    : computed.remainingToman === 0
      ? m.remainingZero
      : m.remaining(formatNumber(computed.remainingToman, locale, 0));
  const latestMessage = detail.messages.length > 0 ? detail.messages[detail.messages.length - 1] : null;
  const olderMessages = [...detail.messages.slice(0, -1)].reverse();
  const tabs = [
    { key: "receipts" as const, label: m.tabs.receipts },
    { key: "chat" as const, label: m.tabs.chat },
    { key: "members" as const, label: m.tabs.members },
    { key: "split" as const, label: m.tabs.split },
  ];

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
      {topBar}
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pt-6">
        {notice && (
          <p className="fixed inset-x-4 bottom-32 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-lg" role="status">
            <Check size={17} weight="bold" className="text-brand" aria-hidden />
            {notice}
          </p>
        )}

        <section className="flex min-w-0 flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <p className="break-words text-sm font-bold text-brand-ink">{detail.group.cafeName}</p>
            <h1 className="break-words text-2xl font-black leading-tight tracking-tight sm:text-3xl">{detail.group.name}</h1>
          </div>
          <div className="rounded-2xl bg-sunken p-4">
            <p className="text-xs font-semibold text-muted">{m.totalLabel}</p>
            <p className="mt-1 break-words text-2xl font-black tabular-nums tracking-tight sm:text-3xl">
              {totalSet ? `${formatToman(detail.group.totalRial, locale)} ${copy.common.toman}` : m.totalUnset}
            </p>
          </div>
          {detail.split && me && me.amountRial !== null && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-4">
              <div>
                <p className="text-xs font-bold text-brand-ink">{m.yourShare}</p>
                <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">
                  {formatToman(me.amountRial, locale)} {copy.common.toman}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${me.paid ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                {me.paid ? m.paid : m.unpaid}
              </span>
            </div>
          )}
          {detail.group.cardNumber && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-bg p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                  <CreditCard size={20} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-muted">{m.cafeCardTitle}</p>
                  <p dir="ltr" className="break-all text-sm font-black tabular-nums tracking-wide sm:text-base">
                    {formatCardDisplay(detail.group.cardNumber, locale)}
                  </p>
                </div>
              </div>
              <CopyButton
                value={detail.group.cardNumber}
                label={m.copyCard}
                copiedLabel={m.cardCopied}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-button-secondary px-4 text-xs font-bold text-button-secondary-text"
              />
            </div>
          )}
          <p className="text-xs text-muted">{formatOrgDate(detail.group.createdAt, locale)}</p>
        </section>

        {latestMessage && (
          <section className="relative overflow-hidden rounded-[28px] border border-brand/25 bg-surface p-5 shadow-[0_20px_45px_-30px_rgb(230_83_30/0.5)] sm:p-6">
            <div aria-hidden className="pointer-events-none absolute -end-12 -top-16 size-44 rounded-full bg-brand-soft/80" />
            <div className="relative flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand">
                    <Megaphone size={22} weight="duotone" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-brand-ink">{m.adminMessageTitle}</p>
                    <p className="mt-0.5 break-words text-sm font-bold text-ink">{m.adminMessageFrom(detail.group.cafeName)}</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-sunken px-2.5 py-1 text-[11px] font-semibold text-muted">
                  {formatOrgDate(latestMessage.createdAt, locale)}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">{latestMessage.body}</p>
              {latestMessage.discountCode && (
                <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-brand/45 bg-brand-soft/55 p-4 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-brand-ink">
                      <Tag size={18} weight="duotone" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-muted">{m.discountTitle}</p>
                      <p dir="ltr" className="mt-0.5 break-all text-xl font-black tracking-wide text-ink">{latestMessage.discountCode}</p>
                    </div>
                  </div>
                  <CopyButton
                    value={latestMessage.discountCode}
                    label={m.copyCode}
                    copiedLabel={m.codeCopied}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-button-primary px-4 text-xs font-bold text-button-primary-text"
                  />
                </div>
              )}
              {olderMessages.length > 0 && (
                <details className="group rounded-2xl bg-sunken px-4 py-2">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs font-bold text-muted [&::-webkit-details-marker]:hidden">
                    <span>{m.adminOlder(formatNumber(olderMessages.length, locale, 0))}</span>
                    <CaretDown size={15} className="shrink-0 text-brand-ink transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <ul className="flex flex-col gap-3 pb-2 pt-1">
                    {olderMessages.map((message) => (
                      <li key={message.id} className="flex flex-col gap-2 rounded-2xl bg-surface p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                          <span className="font-semibold text-brand-ink">{m.messagesFrom(detail.group.cafeName)}</span>
                          <span>{formatOrgDate(message.createdAt, locale)}</span>
                        </div>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{message.body}</p>
                        {message.discountCode && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft/50 px-3 py-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <Tag size={15} className="shrink-0 text-brand-ink" aria-hidden />
                              <span dir="ltr" className="break-all text-sm font-black tracking-wide text-ink">{message.discountCode}</span>
                            </div>
                            <CopyButton
                              value={message.discountCode}
                              label={m.copyCode}
                              copiedLabel={m.codeCopied}
                              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-surface px-3 text-[11px] font-bold text-brand-ink"
                            />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </section>
        )}

        <div role="tablist" aria-label={m.tabsLabel} className="grid grid-cols-4 gap-1 rounded-2xl bg-sunken p-1">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`inline-flex h-11 items-center justify-center rounded-full px-1 text-xs font-bold transition-colors sm:text-sm ${
                tab === item.key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "receipts" && (
          <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black tracking-tight">{m.receiptsTitle}</h2>
              <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(detail.receipts.length, locale, 0)}
              </span>
            </div>
            {detail.receipts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                <Receipt size={30} weight="duotone" className="text-brand-ink" aria-hidden />
                <p className="text-sm text-muted">{m.receiptsEmpty}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {detail.receipts.map((receipt) => {
                  const url = orgReceiptFileUrl(receipt.id, token ?? undefined);
                  return (
                    <button
                      key={receipt.id}
                      type="button"
                      onClick={() => setPreview(receipt.id)}
                      className="overflow-hidden rounded-2xl border border-line bg-bg text-start"
                    >
                      <DeferredImage
                        src={url}
                        alt={m.receiptAlt}
                        className="aspect-[4/3] w-full bg-sunken text-brand-ink"
                        imgClassName="aspect-[4/3] w-full object-cover object-top"
                        fallback={<Receipt size={26} weight="duotone" aria-hidden />}
                      />
                      <span className="block px-3 py-2 text-xs font-medium text-muted">{formatOrgDate(receipt.createdAt, locale)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "chat" && !user && (
          <section className="flex min-w-0 flex-col gap-4">
            <h2 className="text-lg font-black tracking-tight">{authMode === "signup" ? m.chatSignup : m.chatLogin}</h2>
            <p className="text-sm text-muted">
              {authMode === "signup" ? t.auth.haveAccount : t.auth.needAccount}{" "}
              <button
                type="button"
                className="font-semibold text-brand-ink"
                onClick={() => setAuthMode(authMode === "signup" ? "login" : "signup")}
              >
                {authMode === "signup" ? t.auth.haveAccountAction : t.auth.needAccountAction}
              </button>
            </p>
            <AccountForm key={authMode} mode={authMode} initialNickname={me?.displayName} />
          </section>
        )}

        {tab === "chat" && user?.termsAccepted && (
          <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="flex items-center gap-2 text-lg font-black tracking-tight">
                <ChatCircleText size={20} weight="duotone" className="shrink-0 text-brand-ink" aria-hidden />
                {m.chatTitle}
              </h2>
              <p className="text-sm leading-relaxed text-muted">{m.chatHint}</p>
            </div>
            {detail.chat.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                <ChatCircleText size={30} weight="duotone" className="text-brand-ink" aria-hidden />
                <p className="text-sm text-muted">{m.chatEmpty}</p>
              </div>
            ) : (
              <ul className="flex max-h-[420px] flex-col gap-3 overflow-y-auto pe-1">
                {detail.chat.map((message) => {
                  const mine = message.memberId === detail.me.memberId;
                  return (
                    <li key={message.id} className={`flex min-w-0 flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
                      <div className="flex flex-wrap items-center gap-2 px-1 text-[11px] text-muted">
                        <span className={`font-bold ${mine ? "text-brand-ink" : "text-ink"}`}>
                          {mine ? m.you : message.displayName}
                        </span>
                        <span>{formatOrgDate(message.createdAt, locale)}</span>
                      </div>
                      <p
                        className={`max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          mine ? "rounded-ee-md bg-brand-soft text-ink" : "rounded-es-md bg-sunken text-ink"
                        }`}
                      >
                        {message.body}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            <form onSubmit={(event) => void sendChat(event)} className="flex flex-col gap-2.5 border-t border-line pt-4">
              <label className="sr-only" htmlFor="org-member-chat">{m.chatPlaceholder}</label>
              <div className="flex flex-col gap-2 min-[420px]:flex-row">
                <input
                  id="org-member-chat"
                  className={inputClass}
                  value={chatBody}
                  maxLength={500}
                  disabled={sendingChat}
                  placeholder={m.chatPlaceholder}
                  onChange={(event) => {
                    setChatBody(event.target.value);
                    setChatError("");
                  }}
                />
                <button type="submit" disabled={sendingChat} className={`${primaryButton} shrink-0 min-[420px]:w-auto`}>
                  <PaperPlaneTilt size={17} weight="fill" className="rtl:-scale-x-100" aria-hidden />
                  {sendingChat ? m.chatSending : m.chatSend}
                </button>
              </div>
              {chatError && <p className="text-sm font-medium text-danger" role="alert">{chatError}</p>}
            </form>
          </section>
        )}

        {tab === "members" && (
          <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black tracking-tight">{m.membersTitle}</h2>
              <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(detail.members.length, locale, 0)}
              </span>
            </div>
            {detail.members.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">{m.membersEmpty}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {detail.members.map((member) => {
                  const isMe = member.id === detail.me.memberId;
                  const shareRial = member.amountRial ?? (mode === "equal" && detail.split ? computed.equalMap.get(member.id) ?? null : null);
                  return (
                    <li
                      key={member.id}
                      className={`flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-3 ${isMe ? "bg-brand-soft/50" : "bg-sunken"}`}
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-sm font-black text-brand-ink">
                        {member.displayName.slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-sm font-bold">
                          <span className="truncate">{member.displayName}</span>
                          {isMe && <span className="shrink-0 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-on-brand">{m.you}</span>}
                        </p>
                        <p className="text-xs tabular-nums text-muted">
                          {member.amountRial !== null
                            ? `${formatToman(member.amountRial, locale)} ${copy.common.toman}`
                            : shareRial !== null
                              ? `${formatToman(shareRial, locale)} ${copy.common.toman}`
                              : formatOrgDate(member.joinedAt, locale)}
                        </p>
                      </div>
                      {detail.split && member.amountRial !== null && (
                        <div className="ms-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${member.paid ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                            {member.paid ? m.paid : m.unpaid}
                          </span>
                          <button
                            type="button"
                            disabled={paidBusy === member.id}
                            onClick={() => void togglePaid(member.id, !member.paid)}
                            className={`inline-flex h-10 items-center whitespace-nowrap rounded-full px-3 text-xs font-bold disabled:opacity-50 ${
                              member.paid ? "bg-surface text-muted" : "bg-brand text-on-brand"
                            }`}
                          >
                            {member.paid ? m.markUnpaid : m.markPaid}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {tab === "split" && (
          <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg font-black tracking-tight">{m.splitTitle}</h2>
              <p className="text-sm leading-relaxed text-muted">{m.splitBody}</p>
            </div>

            {!totalSet ? (
              <p className="rounded-2xl bg-sunken px-4 py-3 text-sm leading-relaxed text-muted">{m.splitNeedsTotal}</p>
            ) : detail.members.length === 0 ? (
              <p className="rounded-2xl bg-sunken px-4 py-3 text-sm leading-relaxed text-muted">{m.membersEmpty}</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 rounded-full bg-sunken p-1">
                  {(["equal", "custom"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setMode(option);
                        setSplitError("");
                      }}
                      className={`inline-flex h-11 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                        mode === option ? "bg-surface text-ink shadow-sm" : "text-muted"
                      }`}
                    >
                      {option === "equal" ? m.splitEqual : m.splitCustom}
                    </button>
                  ))}
                </div>

                {mode === "equal" ? (
                  <ul className="flex flex-col gap-2">
                    {detail.members.map((member) => (
                      <li key={member.id} className="flex items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3 text-sm">
                        <span className="truncate font-semibold">{member.displayName}</span>
                        <span className="shrink-0 font-black tabular-nums">
                          {formatToman(computed.equalMap.get(member.id) ?? 0, locale)} {copy.common.toman}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <p className="text-xs leading-relaxed text-muted">{m.splitCustomHint}</p>
                    <div className="flex flex-col gap-3">
                      {detail.members.map((member) => (
                        <label key={member.id} className="flex flex-col gap-1.5 text-sm font-semibold">
                          {m.shareLabel(member.displayName)}
                          <input
                            className={inputClass}
                            inputMode="numeric"
                            dir="ltr"
                            value={customTexts[member.id] ?? ""}
                            placeholder="0"
                            disabled={splitting}
                            onChange={(event) =>
                              setCustomTexts((current) => ({
                                ...current,
                                [member.id]: formatAmountInput(event.target.value, locale, 0),
                              }))
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <p className={`rounded-2xl px-4 py-3 text-sm font-semibold ${computed.remainingToman === 0 && !computed.invalidCustom ? "bg-success/10 text-success" : "bg-sunken text-muted"}`}>
                      {remainingLabel}
                    </p>
                  </>
                )}

                {detail.split && <p className="text-xs leading-relaxed text-muted">{m.resplitHint}</p>}
                {splitError && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{splitError}</p>}
                <button
                  type="button"
                  disabled={splitting || !canSplit}
                  onClick={() => void submitSplit()}
                  className={`${primaryButton} disabled:!opacity-45`}
                >
                  {splitting ? m.splitting : detail.split ? m.resplit : m.applySplit}
                </button>
              </>
            )}
          </section>
        )}
      </div>

      {preview && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/75 p-4" onClick={() => setPreview(null)} role="dialog" aria-modal="true">
          <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[24px] bg-surface" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-bold">
                <Receipt size={18} aria-hidden />
                {m.receiptAlt}
              </p>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label={copy.common.close}
                className="grid size-10 place-items-center rounded-full bg-sunken text-ink"
              >
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="min-h-0 overflow-auto bg-sunken">
              <DeferredImage
                src={orgReceiptFileUrl(preview, token ?? undefined)}
                alt={m.receiptAlt}
                className="w-full"
                imgClassName="max-h-[78dvh] w-full object-contain"
                fallback={<Receipt size={36} weight="duotone" className="m-12 text-brand-ink" aria-hidden />}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
