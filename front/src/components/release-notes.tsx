"use client";

import { Check } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { lockBodyScroll, unlockBodyScroll } from "@/lib/body-scroll-lock";
import { hasSeenOnboarding } from "@/lib/onboarding";
import {
  hasSeenCurrentRelease,
  markCurrentReleaseSeen,
  unseenReleases,
  RELEASES,
  type ReleaseNote,
} from "@/lib/releases";
import { usePathname } from "next/navigation";
import { isDongiPath, needsTermsAcceptance } from "@/lib/terms";
import { useAuth } from "./auth-provider";
import { LogoWordmark } from "./logo";
import { useStore } from "./store";
import { ghostButton } from "./ui";
import { UpdateAppButton } from "./update-app-button";

export function ReleaseNotes() {
  const { t, settings, sheet, transactions } = useStore();
  const { user, ready } = useAuth();
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [notes, setNotes] = useState<ReleaseNote[]>([]);
  const locale = settings.locale;
  const onboardingPending = !hasSeenOnboarding() && transactions.length === 0;
  const termsPending = isDongiPath(pathname) && (!ready || needsTermsAcceptance(user));
  const inPlusGroup = pathname.startsWith("/app/dong/plus/");
  const visible = open && !inPlusGroup && !sheet && !onboardingPending && !termsPending && notes.length > 0;
  useEffect(() => {
    const showRelease = () => {
      if (location.hash !== "#release-notes") return;
      history.replaceState(history.state, "", location.pathname + location.search);
      setNotes(RELEASES.slice(0, 1));
      setOpen(true);
    };
    showRelease();
    window.addEventListener("hashchange", showRelease);
    return () => window.removeEventListener("hashchange", showRelease);
  }, []);

  useEffect(() => {
    if (sheet || inPlusGroup || onboardingPending || termsPending || hasSeenCurrentRelease()) return;
    const timer = window.setTimeout(() => {
      if (hasSeenCurrentRelease()) return;
      const next = unseenReleases();
      if (!next.length) return;
      setNotes(next);
      setOpen(true);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [sheet, inPlusGroup, onboardingPending, termsPending]);

  useEffect(() => {
    if (!visible) return;
    lockBodyScroll();
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      unlockBodyScroll();
    };
  }, [visible]);

  function dismiss() {
    markCurrentReleaseSeen();
    setOpen(false);
  }

  if (!visible) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink outline-none"
    >
      <motion.div
        className="mx-auto flex min-h-[100dvh] w-full max-w-[440px] flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="flex items-center gap-2.5">
          <LogoWordmark height={28} alt={t.appName} tone="orange" />
        </header>

        <div className="mt-8 flex flex-1 flex-col gap-6 overflow-y-auto pb-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-brand-ink">{notes[0].date[locale]}</p>
            <h1 id={titleId} className="text-3xl font-black tracking-tight text-balance">
              {t.releaseNotes.title}
            </h1>
            <p className="text-base leading-relaxed text-muted">{t.releaseNotes.body}</p>
          </div>

          {notes.map((release) => (
            <section key={release.id} className="flex flex-col gap-3">
              {notes.length > 1 && (
                <h2 className="text-lg font-black tracking-tight">{release.title[locale]}</h2>
              )}
              <ul className="flex flex-col gap-3">
                {release.items.map((item) => (
                  <li key={item[locale]} className="flex items-start gap-3 rounded-2xl bg-sunken px-4 py-3.5">
                    <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
                      <Check size={14} weight="bold" aria-hidden />
                    </span>
                    <p className="text-sm leading-relaxed font-medium">{item[locale]}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-col gap-2 pt-2">
          {offline && <p className="text-sm font-semibold text-danger">{t.settings.updateAppOffline}</p>}
          <UpdateAppButton
            onStart={markCurrentReleaseSeen}
            onOffline={() => setOffline(true)}
          />
          <button type="button" className={ghostButton} onClick={dismiss}>
            {t.releaseNotes.later}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
