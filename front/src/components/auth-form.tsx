"use client";

import { Eye, EyeSlash } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DongApiError } from "@/lib/dong-api";
import { safeAppPath } from "@/lib/dong-money";
import { toLatinDigits } from "@/lib/format";
import { AppLink } from "./app-link";
import { useAuth } from "./auth-provider";
import { LogoWordmark } from "./logo";
import { useStore } from "./store";
import { inputClass, primaryButton } from "./ui";

function normalizePhoneInput(input: string): string | null {
  let value = toLatinDigits(input).replace(/[^\d+]/g, "");
  if (value.startsWith("+98")) value = `0${value.slice(3)}`;
  else if (value.startsWith("0098")) value = `0${value.slice(4)}`;
  else if (value.startsWith("98") && value.length === 12) value = `0${value.slice(2)}`;
  return /^09\d{9}$/.test(value) ? value : null;
}

function normalizeNicknameInput(input: string): string | null {
  const value = input.trim().replace(/\s+/g, " ");
  return value.length >= 2 && value.length <= 32 ? value : null;
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { t } = useStore();
  const { user, ready, login, signup } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const next = safeAppPath(search.get("next"));
  const [phone, setPhone] = useState("");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; nickname?: string; password?: string; terms?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const copy = t.auth;

  useEffect(() => {
    if (ready && user) router.replace(next);
  }, [ready, user, next, router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: typeof fieldErrors = {};
    if (!normalizePhoneInput(phone)) nextErrors.phone = copy.phoneError;
    if (mode === "signup" && !normalizeNicknameInput(nickname)) nextErrors.nickname = copy.nicknameError;
    if (mode === "signup" && (password.length < 6 || password.length > 72)) nextErrors.password = copy.passwordError;
    if (mode === "login" && !password) nextErrors.password = copy.passwordError;
    if (mode === "signup" && !acceptedTerms) nextErrors.terms = copy.termsError;
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    setError("");
    try {
      if (mode === "signup") await signup(phone, nickname, password, acceptedTerms);
      else await login(phone, password);
      router.replace(next);
    } catch (err) {
      const status = err instanceof DongApiError ? err.status : 0;
      const code = err instanceof DongApiError ? err.code : "request_failed";
      if (status === 429 || code === "rate_limited") setError(copy.errors.rate_limited);
      else if (code === "phone_taken") setFieldErrors({ phone: copy.errors.phone_taken });
      else if (code === "invalid_credentials") setError(copy.errors.invalid_credentials);
      else if (code === "terms_required") setFieldErrors({ terms: copy.errors.terms_required });
      else if (code === "invalid_input") setError(copy.errors.invalid_input);
      else setError(copy.errors.request_failed);
    } finally {
      setBusy(false);
    }
  }

  if (!ready || user) {
    return (
      <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="h-8 w-36 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
          <div className="h-12 animate-pulse rounded-xl bg-surface motion-reduce:animate-none" />
          <div className="h-12 animate-pulse rounded-xl bg-surface motion-reduce:animate-none" />
          <div className="h-12 animate-pulse rounded-xl bg-surface motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/" className="w-fit">
        <LogoWordmark height={28} alt={t.appName} tone="orange" />
      </AppLink>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-black tracking-tight">{mode === "signup" ? copy.signupTitle : copy.loginTitle}</h1>
        <p className="text-sm leading-relaxed text-muted">{mode === "signup" ? copy.signupHint : copy.loginHint}</p>
      </div>
      <form className="flex flex-col gap-4 rounded-2xl bg-sunken p-4" onSubmit={(event) => void submit(event)}>
        <label className="flex flex-col gap-2 text-sm font-medium">
          {copy.phone}
          <input
            className={inputClass}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            disabled={busy}
            aria-invalid={Boolean(fieldErrors.phone)}
            onChange={(e) => setPhone(e.target.value)}
          />
          <span className="text-xs leading-relaxed text-muted">{copy.phoneHelper}</span>
          {fieldErrors.phone && <span className="text-sm text-danger">{fieldErrors.phone}</span>}
        </label>
        {mode === "signup" && (
          <label className="flex flex-col gap-2 text-sm font-medium">
            {copy.nickname}
            <input
              className={inputClass}
              autoComplete="nickname"
              value={nickname}
              disabled={busy}
              aria-invalid={Boolean(fieldErrors.nickname)}
              onChange={(e) => setNickname(e.target.value)}
            />
            <span className="text-xs leading-relaxed text-muted">{copy.nicknameHelper}</span>
            {fieldErrors.nickname && <span className="text-sm text-danger">{fieldErrors.nickname}</span>}
          </label>
        )}
        <label className="flex flex-col gap-2 text-sm font-medium">
          {copy.password}
          <span className="relative">
            <input
              className={`${inputClass} pe-12`}
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              disabled={busy}
              aria-invalid={Boolean(fieldErrors.password)}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="absolute inset-y-0 end-2 my-auto inline-flex size-10 items-center justify-center text-muted"
              aria-label={showPassword ? copy.hidePassword : copy.showPassword}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? <EyeSlash size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </span>
          {mode === "signup" && <span className="text-xs leading-relaxed text-muted">{copy.passwordHelper}</span>}
          {fieldErrors.password && <span className="text-sm text-danger">{fieldErrors.password}</span>}
        </label>
        {mode === "signup" && (
          <div className="flex flex-col gap-2">
            <div className="flex items-start gap-3 text-sm font-medium">
              <input
                id="accept-terms"
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-brand"
                checked={acceptedTerms}
                disabled={busy}
                aria-invalid={Boolean(fieldErrors.terms)}
                aria-label={copy.acceptTermsLabel}
                aria-describedby={fieldErrors.terms ? "accept-terms-error" : undefined}
                onChange={(event) => setAcceptedTerms(event.target.checked)}
              />
              <p className="leading-relaxed">
                {copy.acceptTermsBefore && <label htmlFor="accept-terms">{copy.acceptTermsBefore}</label>}
                <AppLink href="/terms" className="font-semibold text-brand-ink underline-offset-4 hover:underline">
                  {copy.termsLink}
                </AppLink>
                <label htmlFor="accept-terms">{copy.acceptTermsAfter}</label>
              </p>
            </div>
            {fieldErrors.terms && <span id="accept-terms-error" className="text-sm text-danger">{fieldErrors.terms}</span>}
          </div>
        )}
        {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
        {fieldErrors.phone === copy.errors.phone_taken && (
          <AppLink href={`/app/login?next=${encodeURIComponent(next)}`} className="text-sm font-semibold text-brand-ink">
            {copy.haveAccountAction}
          </AppLink>
        )}
        <button className={primaryButton} disabled={busy} type="submit">
          {busy ? (mode === "signup" ? copy.signupBusy : copy.loginBusy) : mode === "signup" ? copy.signupAction : copy.loginAction}
        </button>
      </form>
      <p className="text-center text-sm text-muted">
        {mode === "signup" ? copy.haveAccount : copy.needAccount}{" "}
        <AppLink
          href={mode === "signup" ? `/app/login?next=${encodeURIComponent(next)}` : `/app/signup?next=${encodeURIComponent(next)}`}
          className="font-semibold text-brand-ink"
        >
          {mode === "signup" ? copy.haveAccountAction : copy.needAccountAction}
        </AppLink>
      </p>
      <AppLink href="/app" className="text-center text-sm font-semibold text-muted">
        {copy.backToDay}
      </AppLink>
    </div>
  );
}
