"use client";

import {
  ArrowLeft,
  Camera,
  CaretDown,
  Check,
  Copy,
  Download,
  Lock,
  Megaphone,
  PaperPlaneTilt,
  Printer,
  QrCode,
  Receipt,
  Tag,
  Trash,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DeferredImage } from "@/components/deferred-image";
import { useQrDataUrl } from "@/components/org/qr";
import { CopyButton, OrgErrorCard, OrgLoading, OrgPageShell, OrgPanelHeader, useOrgT } from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { formatAmountInput, formatNumber } from "@/lib/format";
import { orgFetch, orgReceiptFileUrl } from "@/lib/org-api";
import { formatOrgDate, formatToman, parseTomanInput, rialToToman, tomanToRial } from "@/lib/org-config";
import type { OrgAccount, OrgGroup, OrgGroupMember, OrgGroupMessage } from "@/lib/org-types";

const MAX_RECEIPTS = 12;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

export function OrgGroupView() {
  const params = useParams();
  const groupId = String(params.groupId ?? "");
  const { locale, copy } = useOrgT();
  const c = copy.panel;
  const g = c.group;
  const router = useRouter();
  const [account, setAccount] = useState<OrgAccount | null>(null);
  const [group, setGroup] = useState<OrgGroup | null>(null);
  const [receipts, setReceipts] = useState<{ id: string; createdAt: string }[]>([]);
  const [members, setMembers] = useState<OrgGroupMember[]>([]);
  const [split, setSplit] = useState(false);
  const [messages, setMessages] = useState<OrgGroupMessage[]>([]);
  const [canMessage, setCanMessage] = useState(false);
  const [messageBody, setMessageBody] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [messageError, setMessageError] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);
  const [origin, setOrigin] = useState("");
  const [name, setName] = useState("");
  const [totalText, setTotalText] = useState("");
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [confirmReceipt, setConfirmReceipt] = useState<string | null>(null);
  const [confirmMember, setConfirmMember] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [tab, setTab] = useState<"info" | "receipts" | "members">("info");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setMissing(false);
    try {
      const [detail, me] = await Promise.all([
        orgFetch(`/groups/${groupId}`),
        orgFetch("/auth/me"),
      ]);
      setAccount(me.account);
      applyDetail(detail);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace("/plus/login");
        return;
      }
      if (err instanceof DongApiError && err.status === 404) {
        setMissing(true);
        return;
      }
      if (err instanceof DongApiError && err.code === "blocked") {
        setError(copy.auth.errors.blocked);
        return;
      }
      setError(g.loadError);
    } finally {
      setLoading(false);
    }
  }, [copy.auth.errors.blocked, g.loadError, groupId, router]);

  function applyDetail(detail: {
    group: OrgGroup;
    receipts: { id: string; createdAt: string }[];
    members: OrgGroupMember[];
    split: boolean;
    canMessage?: boolean;
    messages?: OrgGroupMessage[];
  }) {
    setGroup(detail.group);
    setReceipts(detail.receipts);
    setMembers(detail.members);
    setSplit(detail.split);
    setMessages(detail.messages ?? []);
    setCanMessage(Boolean(detail.canMessage));
    setName(detail.group.name);
    setTotalText(detail.group.totalRial > 0 ? formatAmountInput(String(rialToToman(detail.group.totalRial)), locale, 0) : "");
  }

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const link = group && origin ? `${origin}${group.invitePath}` : null;
  const qr = useQrDataUrl(link, 720);

  const splitTotal = useMemo(
    () => members.reduce((sum, member) => sum + (member.amountRial ?? 0), 0),
    [members],
  );
  const splitMismatch = split && group ? splitTotal !== group.totalRial : false;

  async function logout() {
    setLoggingOut(true);
    try {
      await orgFetch("/auth/logout", { method: "POST" });
    } catch {
      // Session may already be gone.
    }
    router.replace("/plus");
  }

  async function saveGroup(event: React.FormEvent) {
    event.preventDefault();
    if (!group) return;
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (trimmed.length < 2 || trimmed.length > 60) {
      setSaveError(copy.auth.errors.invalid_input);
      return;
    }
    const toman = totalText.trim() ? parseTomanInput(totalText) : 0;
    if (toman === null) {
      setSaveError(copy.auth.errors.invalid_input);
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      const data = await orgFetch(`/groups/${group.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: trimmed, totalRial: tomanToRial(toman) }),
      });
      setGroup((current) => (current ? { ...current, ...data.group } : data.group));
      setName(data.group.name);
      setTotalText(data.group.totalRial > 0 ? formatAmountInput(String(rialToToman(data.group.totalRial)), locale, 0) : "");
      if (data.splitReset) {
        setMembers((current) => current.map((member) => ({ ...member, amountRial: null, paid: false, paidAt: null })));
        setSplit(false);
        setNotice(g.totalReset);
      } else {
        setNotice(g.saved);
      }
    } catch {
      setSaveError(g.saveError);
    } finally {
      setSaving(false);
    }
  }

  async function uploadReceipt(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !group) return;
    setReceiptError("");
    if (!ALLOWED_TYPES.includes(file.type)) {
      setReceiptError(g.receiptType);
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setReceiptError(g.receiptSize);
      return;
    }
    if (receipts.length >= MAX_RECEIPTS) {
      setReceiptError(g.receiptLimit);
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const data = await orgFetch(`/groups/${group.id}/receipts`, { method: "POST", body: form });
      setReceipts((current) => [data.receipt, ...current]);
      setGroup((current) => (current ? { ...current, receiptCount: current.receiptCount + 1 } : current));
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "receipt_limit") setReceiptError(g.receiptLimit);
      else setReceiptError(copy.auth.errors.request_failed);
    } finally {
      setUploading(false);
    }
  }

  async function deleteReceipt(receiptId: string) {
    if (!group) return;
    setReceiptError("");
    try {
      await orgFetch(`/groups/${group.id}/receipts/${receiptId}`, { method: "DELETE" });
      setReceipts((current) => current.filter((item) => item.id !== receiptId));
      setGroup((current) => (current ? { ...current, receiptCount: Math.max(0, current.receiptCount - 1) } : current));
      setConfirmReceipt(null);
    } catch {
      setReceiptError(copy.auth.errors.request_failed);
    }
  }

  async function removeMember(memberId: string) {
    if (!group) return;
    try {
      await orgFetch(`/groups/${group.id}/members/${memberId}`, { method: "DELETE" });
      setMembers((current) => current.filter((member) => member.id !== memberId));
      setConfirmMember(null);
    } catch {
      setSaveError(copy.auth.errors.request_failed);
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!group) return;
    const body = messageBody.trim();
    if (body.length < 1) {
      setMessageError(g.messageRequired);
      return;
    }
    if (body.length > 1000) {
      setMessageError(g.messageTooLong);
      return;
    }
    const code = discountCode.trim();
    if (code.length > 40) {
      setMessageError(g.discountTooLong);
      return;
    }
    setSendingMessage(true);
    setMessageError("");
    try {
      const data = await orgFetch(`/groups/${group.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body, discountCode: code }),
      });
      setMessages((current) => [...current, data.message]);
      setMessageBody("");
      setDiscountCode("");
      setNotice(g.messageSent);
    } catch (err) {
      const errorCode = err instanceof DongApiError ? err.code : "request_failed";
      if (errorCode === "plan_required") {
        setCanMessage(false);
        setMessageError(g.messagesLockedTitle);
      } else {
        setMessageError(g.messageSendError);
      }
    } finally {
      setSendingMessage(false);
    }
  }

  async function deleteGroup() {
    if (!group) return;
    setDeleting(true);
    try {
      await orgFetch(`/groups/${group.id}`, { method: "DELETE" });
      router.replace("/plus/panel");
    } catch {
      setSaveError(g.saveError);
      setDeleting(false);
    }
  }

  async function copyLink() {
    if (!link) return;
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
    setNotice(g.linkCopied);
  }

  function printQr() {
    if (!qr.dataUrl || !group) return;
    const win = window.open("", "_blank", "width=560,height=760");
    if (!win) return;
    const dir = locale === "fa" ? "rtl" : "ltr";
    const cafe = escapeHtml(account?.cafeName ?? copy.brand);
    const groupName = escapeHtml(group.name);
    const caption = escapeHtml(g.qrHint);
    win.document.write(
      `<!doctype html><html dir="${dir}" lang="${locale}"><head><meta charset="utf-8"><title>${groupName}</title>` +
        `<style>body{font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:100vh;margin:0;padding:32px;color:#201c19;background:#fff}` +
        `.cafe{font-size:14px;font-weight:700;color:#b83b12;margin:0}.name{font-size:28px;font-weight:900;margin:0}.hint{font-size:14px;color:#5c514b;margin:0;text-align:center;max-width:42ch}` +
        `img{width:300px;height:300px;object-fit:contain}</style></head><body>` +
        `<p class="cafe">${cafe}</p><h1 class="name">${groupName}</h1>` +
        `<img src="${qr.dataUrl}" alt="QR"><p class="hint">${caption}</p></body></html>`,
    );
    win.document.close();
    window.setTimeout(() => {
      win.focus();
      win.print();
    }, 250);
  }

  if (missing) {
    return (
      <OrgPageShell>
        <div className="flex flex-col items-start gap-4 pt-10">
          <OrgErrorCard message={g.missing}>
            <Link href="/plus/panel" className="inline-flex h-11 items-center rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text">
              {g.back}
            </Link>
          </OrgErrorCard>
        </div>
      </OrgPageShell>
    );
  }

  if (error && !account) {
    return (
      <OrgPageShell>
        <div className="pt-10">
          <OrgErrorCard message={error} retryLabel={copy.common.retry} onRetry={() => void load()} />
        </div>
      </OrgPageShell>
    );
  }

  if (loading || !group || !account) {
    return (
      <OrgPageShell>
        {error ? (
          <div className="pt-10"><OrgErrorCard message={error} retryLabel={copy.common.retry} onRetry={() => void load()} /></div>
        ) : (
          <div className="pt-10"><OrgLoading label={copy.common.loading} /></div>
        )}
      </OrgPageShell>
    );
  }

  const shareSumLabel = `${formatToman(splitTotal, locale)} ${copy.common.toman}`;
  const tabs = [
    { key: "info" as const, label: g.tabInfo },
    { key: "receipts" as const, label: g.tabReceipts },
    { key: "members" as const, label: g.tabMembers },
  ];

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href="/plus/panel" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-sunken px-4 text-sm font-semibold text-ink">
              <ArrowLeft size={16} className="rtl:rotate-180" aria-hidden />
              {g.back}
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand-ink">
              <QrCode size={15} aria-hidden />
              {formatToman(group.totalRial, locale)} {copy.common.toman}
            </span>
          </div>
          <p className="text-xs font-medium text-muted">{formatOrgDate(group.createdAt, locale)}</p>
        </div>

        {notice && (
          <p className="fixed inset-x-4 bottom-6 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-lg" role="status">
            <Check size={17} weight="bold" className="text-brand" aria-hidden />
            {notice}
          </p>
        )}

        <section className="relative overflow-hidden rounded-[28px] border border-brand/25 bg-surface p-5 shadow-[0_20px_45px_-30px_rgb(230_83_30/0.5)] sm:p-6">
          <div aria-hidden className="pointer-events-none absolute -end-12 -top-16 size-44 rounded-full bg-brand-soft/80" />
          <div className="relative flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand">
                  <Megaphone size={22} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-black tracking-tight">{g.messagesTitle}</h2>
                  <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-muted">{g.messagesHint}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(messages.length, locale, 0)}
              </span>
            </div>

            {!canMessage && (
              <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-bg p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-surface text-brand-ink">
                    <Lock size={19} weight="duotone" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{g.messagesLockedTitle}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{g.messagesLockedBody}</p>
                  </div>
                </div>
                <Link
                  href="/plus/plan"
                  className="inline-flex h-10 shrink-0 items-center rounded-full bg-button-primary px-4 text-sm font-bold text-button-primary-text"
                >
                  {g.messagesUpgrade}
                </Link>
              </div>
            )}

            {canMessage && (
              <form onSubmit={(event) => void sendMessage(event)} className="flex flex-col gap-3 rounded-2xl border border-line bg-bg p-4">
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  {g.messageLabel}
                  <textarea
                    className={`${inputClass} min-h-28 resize-y`}
                    value={messageBody}
                    maxLength={1000}
                    disabled={sendingMessage}
                    placeholder={g.messagePlaceholder}
                    onChange={(event) => {
                      setMessageBody(event.target.value);
                      setMessageError("");
                    }}
                  />
                </label>
                <div className="flex flex-col gap-2 text-sm font-semibold">
                  <label htmlFor="org-discount-code">{g.discountLabel}</label>
                  <div className="flex flex-col gap-2 min-[480px]:flex-row">
                    <input
                      id="org-discount-code"
                      className={inputClass}
                      dir="ltr"
                      value={discountCode}
                      maxLength={40}
                      disabled={sendingMessage}
                      placeholder={g.discountPlaceholder}
                      onChange={(event) => {
                        setDiscountCode(event.target.value);
                        setMessageError("");
                      }}
                    />
                    <button
                      type="submit"
                      disabled={sendingMessage}
                      className={`${primaryButton} shrink-0 min-[480px]:w-auto`}
                    >
                      <PaperPlaneTilt size={17} weight="fill" className="rtl:-scale-x-100" aria-hidden />
                      {sendingMessage ? g.sendingMessage : g.sendMessage}
                    </button>
                  </div>
                </div>
                {messageError && <p className="text-sm font-medium text-danger" role="alert">{messageError}</p>}
              </form>
            )}

            {messages.length > 0 ? (
              <details className="group rounded-2xl bg-sunken px-4 py-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs font-bold text-muted [&::-webkit-details-marker]:hidden">
                  <span>{g.messagesHistory} ({formatNumber(messages.length, locale, 0)})</span>
                  <CaretDown size={15} className="shrink-0 text-brand-ink transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <ul className="flex flex-col gap-2.5 pb-2 pt-1">
                  {[...messages].reverse().map((message) => (
                    <li key={message.id} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                        <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-brand-ink">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-black text-brand-ink">
                            {account.cafeName.slice(0, 1)}
                          </span>
                          <span className="break-words">{g.messageFromCafe}</span>
                        </span>
                        <span>{formatOrgDate(message.createdAt, locale)}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{message.body}</p>
                      {message.discountCode && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft/50 px-3 py-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Tag size={15} className="shrink-0 text-brand-ink" aria-hidden />
                            <span className="text-[11px] font-semibold text-muted">{g.discountBadge}:</span>
                            <span dir="ltr" className="break-all font-black tracking-wide text-ink">{message.discountCode}</span>
                          </div>
                          <CopyButton
                            value={message.discountCode}
                            label={copy.common.copy}
                            copiedLabel={copy.common.copied}
                            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full bg-surface px-3 text-[11px] font-bold text-brand-ink"
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <p className="rounded-2xl border border-dashed border-line bg-bg px-4 py-6 text-center text-sm text-muted">{g.messagesEmpty}</p>
            )}
          </div>
        </section>

        <div role="tablist" aria-label={g.tabsLabel} className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`inline-flex h-11 items-center justify-center rounded-full px-2 text-xs font-bold transition-colors sm:text-sm ${
                tab === item.key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "info" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="flex h-fit min-w-0 flex-col gap-5 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-xl font-black tracking-tight">{g.qrTitle}</h1>
              <p className="text-sm leading-relaxed text-muted">{g.qrHint}</p>
            </div>
            <div className="mx-auto flex w-full max-w-[280px] flex-col items-center gap-3 rounded-[24px] border border-line bg-bg p-4">
              <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-2xl bg-white p-3">
                {qr.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr.dataUrl} alt={`QR ${group.name}`} className="size-full object-contain" />
                ) : (
                  <QrCode size={64} className="text-ink" aria-hidden />
                )}
              </div>
              <div className="text-center">
                <p className="text-base font-black tracking-tight">{group.name}</p>
                <p className="mt-0.5 text-xs text-muted">{account.cafeName}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2">
              <button
                type="button"
                onClick={() => void copyLink()}
                className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-button-primary px-4 text-sm font-bold text-button-primary-text transition-transform active:scale-[0.98]"
              >
                <Copy size={17} className="shrink-0" aria-hidden />
                {g.copyLink}
              </button>
              <a
                href={qr.dataUrl || undefined}
                download={`${group.name}-qr.png`}
                aria-disabled={!qr.dataUrl}
                className={`inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-button-secondary px-4 text-sm font-semibold text-button-secondary-text transition-transform active:scale-[0.98] ${qr.dataUrl ? "" : "pointer-events-none opacity-50"}`}
              >
                <Download size={17} className="shrink-0" aria-hidden />
                {g.downloadQr}
              </a>
              <button
                type="button"
                onClick={printQr}
                className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-sunken px-4 text-sm font-semibold text-ink"
              >
                <Printer size={17} className="shrink-0" aria-hidden />
                {g.printQr}
              </button>
              <Link
                href={group.invitePath}
                target="_blank"
                className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-sunken px-4 text-sm font-semibold text-ink"
              >
                <QrCode size={17} className="shrink-0" aria-hidden />
                {g.openCustomer}
              </Link>
            </div>
            {link && (
              <p dir="ltr" className="break-all rounded-2xl bg-sunken px-3.5 py-2.5 text-center text-[11px] font-medium text-muted">
                {link}
              </p>
            )}
          </section>

          <form onSubmit={(event) => void saveGroup(event)} className="flex h-fit min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <h2 className="text-lg font-black tracking-tight">{g.editTitle}</h2>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {g.name}
              <input
                className={inputClass}
                value={name}
                maxLength={60}
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
              />
              <span className="text-xs font-normal leading-relaxed text-muted">{g.nameHelper}</span>
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {g.total}
              <input
                className={inputClass}
                inputMode="numeric"
                dir="ltr"
                value={totalText}
                placeholder="0"
                disabled={saving}
                onChange={(event) => setTotalText(formatAmountInput(event.target.value, locale, 0))}
              />
            </label>
            {saveError && <p className="text-sm font-medium text-danger" role="alert">{saveError}</p>}
            <button className={primaryButton} type="submit" disabled={saving}>
              {saving ? copy.common.saving : g.save}
            </button>
          </form>
        </div>
        )}

        {tab === "receipts" && (
          <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="text-lg font-black tracking-tight">{g.receiptsTitle}</h2>
                <p className="text-sm leading-relaxed text-muted">{g.receiptsHint}</p>
              </div>
              <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(receipts.length, locale, 0)} / {formatNumber(MAX_RECEIPTS, locale, 0)}
              </span>
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void uploadReceipt(event)} />
            <button
              type="button"
              disabled={uploading || receipts.length >= MAX_RECEIPTS}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-full bg-button-secondary px-5 text-sm font-semibold text-button-secondary-text disabled:opacity-50"
            >
              <Camera size={18} aria-hidden />
              {uploading ? g.uploading : g.addReceipt}
            </button>
            {receiptError && <p className="text-sm font-medium text-danger" role="alert">{receiptError}</p>}
            {receipts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                <Receipt size={30} weight="duotone" className="text-brand-ink" aria-hidden />
                <p className="text-sm text-muted">{g.receiptsEmpty}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {receipts.map((receipt) => (
                  <div key={receipt.id} className="overflow-hidden rounded-2xl border border-line bg-bg">
                    <DeferredImage
                      src={orgReceiptFileUrl(receipt.id)}
                      alt={g.receiptAlt}
                      className="aspect-[4/3] w-full bg-sunken text-brand-ink"
                      imgClassName="aspect-[4/3] w-full object-cover object-top"
                      fallback={<Receipt size={26} weight="duotone" aria-hidden />}
                    />
                    {confirmReceipt === receipt.id ? (
                      <div className="flex items-center gap-1 p-2">
                        <button
                          type="button"
                          onClick={() => void deleteReceipt(receipt.id)}
                          className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-danger/10 text-xs font-bold text-danger"
                        >
                          {g.deleteReceiptConfirm}
                        </button>
                        <button
                          type="button"
                          aria-label={copy.common.cancel}
                          onClick={() => setConfirmReceipt(null)}
                          className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-muted"
                        >
                          <X size={14} aria-hidden />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReceipt(receipt.id)}
                        className="flex h-10 w-full items-center justify-center gap-1.5 text-xs font-semibold text-muted hover:text-danger"
                      >
                        <Trash size={14} aria-hidden />
                        {g.deleteReceipt}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === "members" && (
          <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black tracking-tight">{g.membersTitle}</h2>
              <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
                {formatNumber(members.length, locale, 0)}
              </span>
            </div>
            {members.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center">
                <UsersThree size={30} weight="duotone" className="text-brand-ink" aria-hidden />
                <p className="text-sm text-muted">{g.membersEmpty}</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {members.map((member) => (
                  <li key={member.id} className="flex items-center gap-3 rounded-2xl bg-sunken px-3.5 py-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-sm font-black text-brand-ink">
                      {member.displayName.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{member.displayName}</p>
                      <p className="text-xs text-muted">
                        {member.amountRial !== null
                          ? `${formatToman(member.amountRial, locale)} ${copy.common.toman}`
                          : formatOrgDate(member.joinedAt, locale)}
                      </p>
                    </div>
                    {member.amountRial !== null && (
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${member.paid ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                        {member.paid ? g.paid : g.unpaid}
                      </span>
                    )}
                    {confirmMember === member.id ? (
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void removeMember(member.id)}
                          className="inline-flex h-9 items-center rounded-full bg-danger/10 px-3 text-xs font-bold text-danger"
                        >
                          {g.removeMemberConfirm}
                        </button>
                        <button
                          type="button"
                          aria-label={copy.common.cancel}
                          onClick={() => setConfirmMember(null)}
                          className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-muted"
                        >
                          <X size={13} aria-hidden />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmMember(member.id)}
                        className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-danger"
                        aria-label={g.removeMember}
                      >
                        <Trash size={16} aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto flex flex-col gap-2 rounded-2xl bg-bg p-4">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm font-bold">
                <span>{g.splitSummary}</span>
                <span className="tabular-nums">{shareSumLabel}</span>
              </div>
              <p className={`text-xs leading-relaxed ${splitMismatch ? "font-semibold text-danger" : "text-muted"}`}>
                {!split ? g.splitUnassigned : splitMismatch ? g.splitMismatch : copy.panel.member.remainingZero}
              </p>
            </div>
          </section>
        )}

        <section className="flex min-w-0 flex-col gap-3 rounded-[24px] border border-danger/30 bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-base font-black text-danger">{g.dangerTitle}</h2>
            <p className="max-w-xl text-sm leading-relaxed text-muted">{g.dangerBody}</p>
          </div>
          {confirmDelete ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void deleteGroup()}
                className="inline-flex h-11 items-center rounded-full bg-danger px-5 text-sm font-bold text-white disabled:opacity-50"
              >
                {g.deleteConfirm}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex h-11 items-center rounded-full bg-sunken px-4 text-sm font-semibold text-ink"
              >
                {copy.common.cancel}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-danger/10 px-5 text-sm font-bold text-danger"
            >
              <Trash size={17} aria-hidden />
              {g.deleteGroup}
            </button>
          )}
        </section>
      </main>
    </OrgPageShell>
  );
}
