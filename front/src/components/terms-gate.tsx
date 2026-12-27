"use client";

import { usePathname } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { isDongiPath, needsTermsAcceptance, termsByLocale } from "@/lib/terms";
import { useAuth } from "./auth-provider";
import { LogoWordmark } from "./logo";
import { useStore } from "./store";
import { ghostButton, primaryButton } from "./ui";

export function TermsGate() {
  const { user, ready } = useAuth();
  const pathname = usePathname();
  if (!ready || !isDongiPath(pathname) || !needsTermsAcceptance(user)) return null;
  return <TermsGateDialog />;
}

function TermsGateDialog() {
  const { t, settings } = useStore();
  const { acceptTerms, logout, loggingOut } = useAuth();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const copy = t.auth;
  const doc = termsByLocale[settings.locale];

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  async function confirm() {
    if (!accepted || busy) return;
    setBusy(true);
    setError("");
    try {
      await acceptTerms();
    } catch {
      setError(copy.termsGateError);
      setBusy(false);
    }
  }

  async function leave() {
    if (busy || loggingOut) return;
    setBusy(true);
    setError("");
    try {
      await logout();
    } catch {
      setError(copy.logoutFailed);
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-dvh w-full max-w-none overflow-hidden border-0 bg-bg p-0 text-ink outline-none backdrop:bg-bg"
    >
      <div className="mx-auto flex h-dvh w-full max-w-[440px] flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <header className="flex shrink-0 items-center">
          <LogoWordmark height={28} alt={t.appName} tone="orange" />
        </header>

        <div className="mt-6 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-4">
          <div className="flex flex-col gap-2">
            <h1 id={titleId} ref={headingRef} tabIndex={-1} className="text-3xl font-black tracking-tight outline-none">
              {copy.termsGateTitle}
            </h1>
            <p className="text-base leading-relaxed text-muted">{copy.termsGateBody}</p>
            <p className="text-sm text-muted">{doc.updated}</p>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-black tracking-tight">{doc.title}</h2>
            {doc.intro.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-8">{paragraph}</p>
            ))}
          </div>

          {doc.sections.map((section) => (
            <section key={section.id} className="flex flex-col gap-3">
              <h3 className="text-base font-black tracking-tight">{section.title}</h3>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="text-sm leading-8">{paragraph}</p>
              ))}
              {section.items && (
                <ul className="flex list-disc flex-col gap-2 ps-5 text-sm leading-8">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-line pt-3">
          <div className="flex items-start gap-3 text-sm font-medium">
            <input
              id="gate-accept-terms"
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-brand"
              checked={accepted}
              disabled={busy}
              aria-label={copy.acceptTermsLabel}
              onChange={(event) => setAccepted(event.target.checked)}
            />
            <label htmlFor="gate-accept-terms" className="min-w-0 flex-1 leading-relaxed">
              {copy.acceptTermsLabel}
            </label>
          </div>
          {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
          <button type="button" className={primaryButton} disabled={!accepted || busy} onClick={() => void confirm()}>
            {busy && !loggingOut ? copy.termsGateBusy : copy.termsGateAccept}
          </button>
          <button type="button" className={ghostButton} disabled={busy || loggingOut} onClick={() => void leave()}>
            {copy.termsGateLogout}
          </button>
        </div>
      </div>
    </dialog>
  );
}
