"use client";

import { ArrowLeft, Check, Eye, EyeSlash, ShieldCheck } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { OrgPublicHeader, useOrgT } from "@/components/org/shell";
import { inputClass, primaryButton } from "@/components/ui";
import { DongApiError } from "@/lib/dong-api";
import { orgFetch } from "@/lib/org-api";
import { toLatinDigits } from "@/lib/format";

function normalizePhoneInput(input: string): string | null {
  let value = toLatinDigits(input).replace(/[^\d+]/g, "");
  if (value.startsWith("+98")) value = `0${value.slice(3)}`;
  else if (value.startsWith("0098")) value = `0${value.slice(4)}`;
  else if (value.startsWith("98") && value.length === 12) value = `0${value.slice(2)}`;
  return /^09\d{9}$/.test(value) ? value : null;
}

export function OrgAuthView({ mode }: { mode: "login" | "signup" }) {
  const { locale, copy } = useOrgT();
  const c = copy.auth;
  const router = useRouter();
  const search = useSearchParams();
  const selectedPlan = search.get("plan");
  const planKey = selectedPlan === "pro" || selectedPlan === "max" ? selectedPlan : null;
  const [cafeName, setCafeName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ cafeName?: string; phone?: string; password?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void orgFetch("/auth/me")
      .then(() => {
        if (alive && !busy) router.replace("/plus/panel");
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // Only check the existing session when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: typeof fieldErrors = {};
    const name = cafeName.trim().replace(/\s+/g, " ");
    const normalizedPhone = normalizePhoneInput(phone);
    if (mode === "signup" && (name.length < 2 || name.length > 60)) nextErrors.cafeName = c.fieldErrors.cafeName;
    if (!normalizedPhone) nextErrors.phone = c.fieldErrors.phone;
    if (mode === "signup" && (password.length < 6 || password.length > 72)) nextErrors.password = c.fieldErrors.password;
    if (mode === "login" && !password) nextErrors.password = c.fieldErrors.password;
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        await orgFetch("/auth/signup", {
          method: "POST",
          body: JSON.stringify({ cafeName: name, phone: normalizedPhone, password }),
        });
        router.replace(planKey ? `/plus/plan?plan=${planKey}` : "/plus/panel");
      } else {
        await orgFetch("/auth/login", {
          method: "POST",
          body: JSON.stringify({ phone: normalizedPhone, password }),
        });
        router.replace(planKey ? `/plus/plan?plan=${planKey}` : "/plus/panel");
      }
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (code === "phone_taken") setFieldErrors((current) => ({ ...current, phone: c.errors.phone_taken }));
      else if (code === "invalid_credentials") setError(c.errors.invalid_credentials);
      else if (code === "blocked") setError(c.errors.blocked);
      else if (code === "rate_limited") setError(c.errors.rate_limited);
      else if (code === "invalid_input") setError(c.errors.invalid_input);
      else setError(c.errors.request_failed);
    } finally {
      setBusy(false);
    }
  }

  const planName = planKey ? copy.plans[planKey].name : null;
  const planPrice = planKey ? `${copy.plans[planKey].price} ${copy.plus.pricing.unit}` : null;

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
      <OrgPublicHeader locale={locale} copy={copy} backHref="/plus" backLabel={c.backPlus} />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:gap-8 sm:px-6 sm:py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:items-start md:py-16">
        <form onSubmit={(event) => void submit(event)} className="flex min-w-0 flex-col gap-5 rounded-[28px] border border-line bg-surface p-5 sm:p-8">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{mode === "signup" ? c.signupTitle : c.loginTitle}</h1>
            <p className="text-sm leading-relaxed text-muted">{mode === "signup" ? c.signupBody : c.loginBody}</p>
          </div>

          {mode === "signup" && planName && planPrice && (
            <p className="inline-flex max-w-full items-center gap-2 self-start rounded-full bg-brand-soft px-3.5 py-1.5 text-xs font-bold text-brand-ink">
              <Check size={15} weight="bold" className="shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{planName} · {planPrice}</span>
            </p>
          )}

          <div className="flex flex-col gap-4">
            {mode === "signup" && (
              <label className="flex flex-col gap-2 text-sm font-semibold">
                {c.cafeName}
                <input
                  className={inputClass}
                  autoComplete="organization"
                  value={cafeName}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.cafeName)}
                  onChange={(event) => setCafeName(event.target.value)}
                />
                <span className="text-xs font-normal leading-relaxed text-muted">{c.cafeNameHelper}</span>
                {fieldErrors.cafeName && <span className="text-sm font-medium text-danger">{fieldErrors.cafeName}</span>}
              </label>
            )}

            <label className="flex flex-col gap-2 text-sm font-semibold">
              {c.phone}
              <input
                className={inputClass}
                type="tel"
                inputMode="tel"
                dir="ltr"
                autoComplete="username"
                placeholder="09123456789"
                value={phone}
                disabled={busy}
                aria-invalid={Boolean(fieldErrors.phone)}
                onChange={(event) => setPhone(event.target.value)}
              />
              <span className="text-xs font-normal leading-relaxed text-muted">{c.phoneHelper}</span>
              {fieldErrors.phone && <span className="text-sm font-medium text-danger">{fieldErrors.phone}</span>}
            </label>

            <label className="flex flex-col gap-2 text-sm font-semibold">
              {c.password}
              <span className="relative">
                <input
                  className={`${inputClass} pe-12`}
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  disabled={busy}
                  aria-invalid={Boolean(fieldErrors.password)}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 end-2 my-auto inline-flex size-10 items-center justify-center rounded-full text-muted hover:bg-sunken"
                  aria-label={showPassword ? c.hidePassword : c.showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeSlash size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                </button>
              </span>
              {mode === "signup" && <span className="text-xs font-normal leading-relaxed text-muted">{c.passwordHelper}</span>}
              {fieldErrors.password && <span className="text-sm font-medium text-danger">{fieldErrors.password}</span>}
            </label>
          </div>

          {error && (
            <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">
              {error}
            </p>
          )}

          <button className={primaryButton} type="submit" disabled={busy}>
            {busy ? (mode === "signup" ? c.busySignup : c.busyLogin) : mode === "signup" ? c.submitSignup : c.submitLogin}
          </button>

          <div className="flex flex-col gap-2 text-sm text-muted">
            <p>
              {mode === "signup" ? c.haveAccount : c.noAccount}{" "}
              <Link
                href={mode === "signup" ? "/plus/login" : "/plus/signup"}
                className="font-bold text-brand-ink underline underline-offset-4"
              >
                {mode === "signup" ? c.loginLink : c.signupLink}
              </Link>
            </p>
            {mode === "signup" && (
              <p className="text-xs leading-relaxed">
                {c.termsNote}{" "}
                <Link href="/terms" className="font-semibold text-brand-ink underline underline-offset-4">
                  {c.termsLink}
                </Link>
              </p>
            )}
          </div>
        </form>

        <aside className="flex min-w-0 flex-col gap-5 rounded-[28px] bg-brand-soft p-5 sm:p-8">
          <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-surface text-brand-ink">
            <ShieldCheck size={26} weight="duotone" aria-hidden />
          </span>
          <h2 className="text-xl font-black leading-snug tracking-tight">{copy.plus.finalCta.title}</h2>
          <ul className="flex flex-col gap-3">
            {copy.plus.features.items.slice(0, 3).map((item) => (
              <li key={item.title} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink">
                <Check size={18} weight="bold" className="mt-0.5 shrink-0 text-success" aria-hidden />
                <span>
                  <span className="font-bold">{item.title}: </span>
                  {item.body}
                </span>
              </li>
            ))}
          </ul>
          <Link href="/plus#pricing" className="inline-flex items-center gap-2 self-start text-sm font-bold text-brand-ink underline underline-offset-4">
            {copy.plus.nav.pricing}
            <ArrowLeft size={16} className="ltr:-scale-x-100" aria-hidden />
          </Link>
        </aside>
      </main>
    </div>
  );
}
