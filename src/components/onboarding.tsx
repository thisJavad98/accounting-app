"use client";

import {
  ArrowDown,
  ArrowRight,
  CalendarDots,
  CaretRight,
  ChatText,
  Check,
  Plus,
  ShieldCheck,
  ShoppingBag,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState } from "react";
import { formatNumber } from "@/lib/format";
import { getOnline, navigateWithRouter } from "@/lib/offline";
import { markOnboardingSeen, ONBOARDING_TOUR_HASH } from "@/lib/onboarding";
import { LogoMark } from "./logo";
import { Money } from "./money";
import { useStore } from "./store";
import { primaryButton } from "./ui";
import { useOnboardingDialog } from "./use-onboarding-dialog";

const stepIds = ["privacy", "manual", "sms", "reports"] as const;
type Step = (typeof stepIds)[number];

const previewCard = "w-full max-w-[16rem] rounded-2xl border border-line bg-surface p-3.5";
const previewIcon = "flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink";
const textButton = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

function OnboardingPreview({ step }: { step: Step }) {
  const { t, settings } = useStore();
  const amount = settings.currency === "IRT" ? 185_000 : settings.currency === "IRR" ? 1_850_000 : 18;

  if (step === "privacy") {
    return (
      <div className="flex flex-col justify-center gap-3 rounded-[1.4rem] border border-line bg-sunken p-4 md:min-h-76 md:gap-4 md:rounded-[1.75rem] md:p-6">
        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-ink md:size-14">
          <ShieldCheck size={29} weight="duotone" aria-hidden />
        </span>
        <ul className="space-y-2.5 text-sm font-semibold md:space-y-3">
          {[t.onboarding.privacyBank, t.onboarding.privacySms, t.onboarding.privacyReview].map((claim) => (
            <li key={claim} className="flex items-start gap-2">
              <Check size={15} weight="bold" className="mt-0.5 shrink-0 text-brand" aria-hidden />
              {claim}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="relative isolate flex min-h-47 flex-col items-center justify-center gap-2 overflow-hidden rounded-[1.4rem] border border-line bg-sunken px-4 py-8 md:min-h-76 md:rounded-[1.75rem]"
    >
      <div className="pointer-events-none absolute -z-10 size-64 rounded-full border border-brand/14" />
      <div className="pointer-events-none absolute -z-10 size-52 rounded-full border border-brand/14 bg-brand-soft/60" />
      <span className="absolute start-3.5 top-3 text-[11px] font-semibold text-muted">
        {t.onboarding.example}
      </span>

      {step === "manual" && (
        <>
          <span className="mb-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-xs font-bold text-on-brand">
            <Plus size={14} weight="bold" />
            {t.nav.add}
          </span>
          <div className={previewCard}>
            <div className="flex items-center gap-2.5">
              <span className={previewIcon}><ShoppingBag size={19} weight="duotone" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{t.onboarding.groceries}</p>
                <p className="text-xs text-muted">{t.form.expense}</p>
              </div>
              <Money value={amount} sign="-" className="flex-wrap justify-end text-sm font-bold" />
            </div>
          </div>
        </>
      )}

      {step === "sms" && (
        <>
          <div className={`${previewCard} -translate-x-2 py-2.5 rtl:translate-x-2`}>
            <div className="flex items-center gap-2.5">
              <span className={previewIcon}><ChatText size={19} weight="duotone" /></span>
              <div>
                <p className="text-xs font-bold">{t.sms.title}</p>
                <Money value={amount} sign="-" className="text-sm font-bold" />
              </div>
            </div>
          </div>
          <ArrowDown size={16} weight="bold" className="text-brand" />
          <div className={`${previewCard} translate-x-2 py-2.5 rtl:-translate-x-2`}>
            <div className="flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-full bg-success/12 text-success">
                <Check size={15} weight="bold" />
              </span>
              <p className="flex-1 text-xs font-bold">{t.form.expense}</p>
              <Money value={amount} className="text-sm font-bold" />
            </div>
          </div>
        </>
      )}

      {step === "reports" && (
        <div className={previewCard}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-muted">{t.onboarding.monthSpending}</p>
              <Money value={amount * 6} className="text-xl font-black tracking-tight" />
            </div>
            <span className={previewIcon}><CalendarDots size={20} weight="duotone" /></span>
          </div>
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            <span className="w-6/12 bg-brand" />
            <span className="w-3/12 bg-brand/65" />
            <span className="w-2/12 bg-brand/40" />
            <span className="w-1/12 bg-brand/20" />
          </div>
        </div>
      )}
    </div>
  );
}

export function Onboarding() {
  const { t, settings, closeSheet, openSheet } = useStore();
  const copy = t.onboarding;
  const [index, setIndex] = useState(0);
  const titleId = useId();
  const descriptionId = useId();
  const { dialogRef, headingRef } = useOnboardingDialog(index);
  const pathname = usePathname();
  const router = useRouter();
  const reduce = useReducedMotion();
  const step = stepIds[index];
  const last = index === stepIds.length - 1;
  const progressText = copy.progress(
    formatNumber(index + 1, settings.locale),
    formatNumber(stepIds.length, settings.locale),
  );

  function finish() {
    markOnboardingSeen();
    closeSheet();
  }

  function startTour() {
    markOnboardingSeen();
    if (pathname === "/app") {
      openSheet({ type: "feature-tour" });
      return;
    }
    if (getOnline()) {
      openSheet({ type: "feature-tour" });
      router.push("/app");
      return;
    }
    closeSheet();
    navigateWithRouter(router, `/app${ONBOARDING_TOUR_HASH}`);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      className="fixed inset-0 m-auto h-dvh max-h-dvh w-full max-w-none overflow-y-auto bg-bg text-ink backdrop:bg-zinc-950/60 md:h-fit md:max-h-[calc(100dvh-3rem)] md:max-w-[48rem] md:rounded-[2rem] md:border md:border-line md:shadow-2xl"
    >
      <div className="mx-auto flex min-h-dvh w-full flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7 md:min-h-0 md:p-8">
        <header className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 font-black tracking-tight">
            <LogoMark size={32} className="rounded-lg" />
            {t.appName}
          </span>
          <button type="button" className={textButton} onClick={() => finish()}>
            {last ? copy.finish : copy.skip}
          </button>
        </header>

        <div className="mt-4 flex flex-1 flex-col justify-center md:mt-5 md:grid md:grid-cols-[1.08fr_1fr] md:items-center md:gap-9">
          <motion.div
            key={step}
            initial={reduce ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.22, ease: "easeOut" }}
          >
            <OnboardingPreview step={step} />
          </motion.div>

          <div className="mt-5 md:mt-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-muted">
              <span>{copy.guide}</span>
              <div className="flex gap-1.5" role="img" aria-label={progressText}>
                {stepIds.map((id, i) => (
                  <span
                    key={id}
                    className={`h-1 rounded-full ${i === index ? "w-5 bg-brand" : i < index ? "w-2.5 bg-brand/45" : "w-2.5 bg-line"}`}
                  />
                ))}
              </div>
            </div>
            <h1
              id={titleId}
              tabIndex={-1}
              ref={headingRef}
              className="mt-2.5 text-[clamp(1.7rem,5.6vw,2.4rem)] leading-[1.27] font-black tracking-tight text-balance focus:outline-none"
            >
              {copy[`${step}Title`]}
              <span className="sr-only"> {progressText}</span>
            </h1>
            <p id={descriptionId} className="mt-2.5 max-w-[35ch] text-sm leading-[1.95] text-muted md:text-[0.94rem]">
              {copy[`${step}Body`]}
            </p>
          </div>
        </div>

        <footer className="mt-5 flex items-center justify-end gap-3 border-t border-line pt-4 md:mt-6">
          {index > 0 && (
            <button type="button" className={`me-auto ${textButton}`} onClick={() => setIndex(index - 1)}>
              <CaretRight size={16} weight="bold" className="rotate-180 rtl:rotate-0" aria-hidden />
              {copy.back}
            </button>
          )}
          <button
            type="button"
            onClick={() => last ? startTour() : setIndex(index + 1)}
            className={`${primaryButton} min-w-0 flex-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand md:max-w-64`}
          >
            {last ? copy.startTour : copy.next}
            <ArrowRight size={18} weight="bold" className="rtl:rotate-180" aria-hidden />
          </button>
        </footer>
      </div>
    </dialog>
  );
}
