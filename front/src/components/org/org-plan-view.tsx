"use client";

import {
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  Image as ImageIcon,
  TelegramLogo,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CopyButton,
  OrgErrorCard,
  OrgLoading,
  OrgPageShell,
  OrgPanelHeader,
  useOrgT,
} from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { formatNumber } from "@/lib/format";
import { orgFetch, orgPaymentReceiptUrl } from "@/lib/org-api";
import {
  ORG_PAYMENT_CARD_DIGITS,
  ORG_PAYMENT_CARD_DISPLAY,
  ORG_TELEGRAM_ID,
  ORG_TELEGRAM_URL,
  formatOrgDate,
} from "@/lib/org-config";
import type { OrgAccount, OrgPaymentRequest } from "@/lib/org-types";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function OrgPlanView() {
  const { locale, copy } = useOrgT();
  const c = copy.panel;
  const p = c.plan;
  const router = useRouter();
  const search = useSearchParams();
  const queryPlan = search.get("plan");
  const [account, setAccount] = useState<OrgAccount | null>(null);
  const [requests, setRequests] = useState<OrgPaymentRequest[] | null>(null);
  const [error, setError] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<"pro" | "max">(queryPlan === "max" ? "max" : "pro");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [me, history] = await Promise.all([orgFetch("/auth/me"), orgFetch("/payment-requests")]);
      setAccount(me.account);
      setRequests(history.requests);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace("/plus/login");
        return;
      }
      if (err instanceof DongApiError && err.code === "blocked") {
        setError(copy.auth.errors.blocked);
        return;
      }
      setError(p.loadError);
    }
  }, [copy.auth.errors.blocked, p.loadError, router]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function logout() {
    setLoggingOut(true);
    try {
      await orgFetch("/auth/logout", { method: "POST" });
    } catch {
      // Session may already be gone.
    }
    router.replace("/plus");
  }

  function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.files?.[0] ?? null;
    event.target.value = "";
    setFileError("");
    if (!next) return;
    if (!ALLOWED_TYPES.includes(next.type)) {
      setFileError(p.receiptType);
      return;
    }
    if (next.size > MAX_IMAGE_BYTES) {
      setFileError(p.receiptSize);
      return;
    }
    setFile(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError("");
    if (selectedPlan !== "pro" && selectedPlan !== "max") {
      setFormError(p.planError);
      return;
    }
    if (file && (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES)) {
      setFileError(!ALLOWED_TYPES.includes(file.type) ? p.receiptType : p.receiptSize);
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("plan", selectedPlan);
      form.append("note", note.trim());
      if (file) form.append("image", file);
      const data = await orgFetch("/payment-requests", { method: "POST", body: form });
      setRequests((current) => [data.request, ...(current ?? [])]);
      setNote("");
      setFile(null);
      setNotice(p.submitted);
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "invalid_plan") setFormError(p.planError);
      else if (code === "rate_limited") setFormError(copy.auth.errors.rate_limited);
      else setFormError(p.failed);
    } finally {
      setSubmitting(false);
    }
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

  if (!account || !requests) {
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

  const plan = copy.plans[account.plan];
  const limit = account.usage.limit;
  const used = account.usage.groups;
  const progress = limit === null ? 100 : Math.min(100, Math.round((used / Math.max(limit, 1)) * 100));
  const expiry = account.planExpiresAt ? formatOrgDate(account.planExpiresAt, locale) : c.dashboard.permanent;
  const selectedCopy = copy.plans[selectedPlan];
  const cardDisplay = locale === "fa" ? ORG_PAYMENT_CARD_DISPLAY.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]) : ORG_PAYMENT_CARD_DISPLAY;

  return (
    <OrgPageShell>
      <OrgPanelHeader
        locale={locale}
        copy={c}
        account={account}
        active="plan"
        loggingOut={loggingOut}
        onLogout={() => void logout()}
      />

      <main className="flex flex-col gap-5 pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/plus/panel" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-sunken px-4 text-sm font-semibold text-ink">
            <ArrowLeft size={16} className="rtl:rotate-180" aria-hidden />
            {p.back}
          </Link>
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{p.title}</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">{p.subtitle}</p>
        </div>

        {notice && (
          <p className="fixed inset-x-4 bottom-6 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-lg" role="status">
            <Check size={17} weight="bold" className="text-brand" aria-hidden />
            {notice}
          </p>
        )}

        <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <p className="text-xs font-bold text-muted">{p.currentPlan}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-black tracking-tight">{plan.name}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-1 text-xs font-semibold text-muted">
                  <Clock size={14} aria-hidden />
                  {expiry}
                </span>
              </div>
            </div>
            <span className="rounded-full bg-brand-soft px-3.5 py-1.5 text-xs font-bold text-brand-ink">{plan.limit}</span>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm font-semibold">
              <span>{plan.limit}</span>
              <span className="tabular-nums text-muted">
                {c.dashboard.usage(formatNumber(used, locale, 0), limit === null ? null : formatNumber(limit, locale, 0))}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
              <div className={`h-full rounded-full ${limit !== null && used >= limit ? "bg-danger" : "bg-brand"}`} style={{ width: `${progress}%` }} />
            </div>
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="flex h-fit min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <CreditCard size={22} weight="duotone" aria-hidden />
            </span>
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg font-black tracking-tight">{p.paymentTitle}</h2>
              <p className="text-sm leading-relaxed text-muted">{p.paymentBody}</p>
            </div>
            <div className="rounded-2xl bg-sunken p-4">
              <p className="text-xs font-semibold text-muted">{p.cardLabel}</p>
              <p dir="ltr" className="mt-1.5 whitespace-nowrap text-center text-[clamp(1.125rem,5vw,1.75rem)] font-black tabular-nums leading-tight tracking-[0.03em] sm:tracking-[0.07em]">{cardDisplay}</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <CopyButton value={ORG_PAYMENT_CARD_DIGITS} label={p.copyCard} copiedLabel={p.copiedCard} />
              <a
                href={ORG_TELEGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-button-secondary px-5 text-sm font-bold text-button-secondary-text transition-transform active:scale-[0.98]"
              >
                <TelegramLogo size={18} weight="fill" aria-hidden />
                {p.telegramAction}
              </a>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-sm">
              <span className="text-muted">{p.telegramLabel}</span>
              <a href={ORG_TELEGRAM_URL} target="_blank" rel="noreferrer" dir="ltr" className="font-bold text-brand-ink hover:underline">
                @{ORG_TELEGRAM_ID}
              </a>
            </div>
            <p className="text-xs leading-relaxed text-muted">{p.telegramHelp}</p>
          </section>

          <form onSubmit={(event) => void submit(event)} className="flex h-fit min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-lg font-black tracking-tight">{p.formTitle}</h2>
              <p className="text-sm leading-relaxed text-muted">{p.formBody}</p>
            </div>

            <fieldset className="flex flex-col gap-2.5">
              <legend className="mb-1 text-sm font-semibold">{p.planLabel}</legend>
              {(["pro", "max"] as const).map((key) => {
                const planCopy = copy.plans[key];
                const active = selectedPlan === key;
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                      active ? "border-brand bg-brand-soft/60" : "border-line bg-bg hover:bg-sunken/60"
                    }`}
                  >
                    <input
                      type="radio"
                      name="plan"
                      value={key}
                      checked={active}
                      disabled={submitting}
                      onChange={() => setSelectedPlan(key)}
                      className="mt-1 size-4 accent-[var(--brand)]"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-black">{planCopy.name}</span>
                        <span className="text-sm font-black tabular-nums">
                          {planCopy.price} {copy.common.toman}
                        </span>
                      </span>
                      <span className="text-xs font-medium text-muted">{planCopy.limit} · {planCopy.period}</span>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <label className="flex flex-col gap-2 text-sm font-semibold">
              {p.noteLabel}
              <input
                className={inputClass}
                value={note}
                maxLength={300}
                disabled={submitting}
                placeholder={p.notePlaceholder}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{p.receiptLabel}</span>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseFile} />
              {file ? (
                <div className="flex items-center gap-3 rounded-2xl bg-sunken p-3">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-ink">
                    <ImageIcon size={20} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.name}</span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setFile(null)}
                    aria-label={p.removeReceipt}
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-muted hover:text-danger"
                  >
                    <X size={16} aria-hidden />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-full bg-button-secondary px-5 text-sm font-semibold text-button-secondary-text disabled:opacity-50"
                >
                  <UploadSimple size={17} aria-hidden />
                  {p.chooseReceipt}
                </button>
              )}
              {fileError && <p className="text-sm font-medium text-danger" role="alert">{fileError}</p>}
            </div>

            {formError && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{formError}</p>}

            <button className={primaryButton} type="submit" disabled={submitting}>
              {submitting ? p.submitting : `${p.submit} · ${selectedCopy.name}`}
            </button>
          </form>
        </div>

        <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black tracking-tight">{p.historyTitle}</h2>
            <span className="rounded-full bg-sunken px-3 py-1 text-xs font-semibold tabular-nums text-muted">
              {formatNumber(requests.length, locale, 0)}
            </span>
          </div>
          {requests.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{p.historyEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {requests.map((request) => (
                <li key={request.id} className="flex flex-col gap-3 rounded-2xl bg-bg p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-black">{p.requestedPlan(copy.plans[request.plan].name)}</p>
                      <p className="text-xs text-muted">{formatOrgDate(request.createdAt, locale)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold tabular-nums">
                        {formatNumber(request.amountToman, locale, 0)} {copy.common.toman}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          request.status === "approved"
                            ? "bg-success/15 text-success"
                            : request.status === "rejected"
                              ? "bg-danger/10 text-danger"
                              : "bg-warning/15 text-warning"
                        }`}
                      >
                        {p.status[request.status]}
                      </span>
                    </div>
                  </div>
                  {(request.note || request.adminNote) && (
                    <dl className="flex flex-col gap-1.5 text-xs">
                      {request.note && (
                        <div className="flex gap-2">
                          <dt className="shrink-0 font-semibold text-muted">{p.noteLabel}:</dt>
                          <dd className="min-w-0 break-words">{request.note}</dd>
                        </div>
                      )}
                      {request.adminNote && (
                        <div className="flex gap-2">
                          <dt className="shrink-0 font-semibold text-muted">{p.adminNote}:</dt>
                          <dd className="min-w-0 break-words">{request.adminNote}</dd>
                        </div>
                      )}
                    </dl>
                  )}
                  {request.hasReceipt && (
                    <a
                      href={orgPaymentReceiptUrl(request.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-10 items-center gap-1.5 self-start rounded-full bg-sunken px-3.5 text-xs font-semibold text-ink"
                    >
                      <ImageIcon size={15} aria-hidden />
                      {p.receiptLabel}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </OrgPageShell>
  );
}
