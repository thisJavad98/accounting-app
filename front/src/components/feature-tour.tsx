"use client";

import { ArrowRight, Check, Plus } from "@phosphor-icons/react";
import { useId, useLayoutEffect, useState } from "react";
import { formatNumber } from "@/lib/format";
import { markOnboardingSeen } from "@/lib/onboarding";
import { useStore } from "./store";
import { primaryButton } from "./ui";
import { useOnboardingDialog } from "./use-onboarding-dialog";

const steps = [
  { target: "add", title: "add" },
  { target: "day", title: "day" },
  { target: "settings", title: "settings" },
  { target: "savings", title: "portfolio" },
  { target: "dong", title: "dong" },
] as const;

export function FeatureTour() {
  const { t, settings, closeSheet, openSheet } = useStore();
  const [index, setIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    panelBottom: number;
  } | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const { dialogRef, headingRef } = useOnboardingDialog(index);
  const { target, title } = steps[index];
  const last = index === steps.length - 1;
  const cutout = spotlight && {
    x1: `${spotlight.left}px`,
    y1: `${spotlight.top}px`,
    x2: `${spotlight.left + spotlight.width}px`,
    y2: `${spotlight.top + spotlight.height}px`,
  };

  useLayoutEffect(() => {
    function measure() {
      const element = document.querySelector<HTMLElement>(`[data-tour-target="${target}"]`);
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      const left = Math.max(0, bounds.left - 4);
      const top = Math.max(0, bounds.top - 4);
      setSpotlight({
        left,
        top,
        width: Math.min(window.innerWidth, bounds.right + 4) - left,
        height: Math.min(window.innerHeight, bounds.bottom + 4) - top,
        panelBottom: Math.max(12, window.innerHeight - top + 12),
      });
    }

    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, [target]);

  function finish() {
    markOnboardingSeen();
    closeSheet();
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
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent text-ink backdrop:bg-transparent"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-zinc-950/70"
        aria-hidden="true"
        style={cutout ? {
          clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${cutout.x1} ${cutout.y1}, ${cutout.x2} ${cutout.y1}, ${cutout.x2} ${cutout.y2}, ${cutout.x1} ${cutout.y2}, ${cutout.x1} ${cutout.y1})`,
        } : undefined}
      />
      {spotlight && (
        <div
          aria-hidden="true"
          data-tour-spotlight={target}
          className="pointer-events-none absolute rounded-md outline-2 outline-brand"
          style={{ left: spotlight.left, top: spotlight.top, width: spotlight.width, height: spotlight.height }}
        />
      )}
      <section
        className="absolute inset-x-4 mx-auto max-w-[25rem] overflow-y-auto overscroll-contain rounded-3xl border border-line bg-surface p-4 shadow-xl sm:p-5"
        style={{
          bottom: spotlight?.panelBottom ?? 16,
          maxHeight: `calc(100dvh - ${spotlight?.panelBottom ?? 16}px - max(12px, env(safe-area-inset-top)))`,
        }}
      >
        <header className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted">
            {t.onboarding.progress(
              formatNumber(index + 1, settings.locale),
              formatNumber(steps.length, settings.locale),
            )}
          </p>
          <button type="button" onClick={finish} className="min-h-11 rounded-full px-3 text-xs font-bold text-muted hover:bg-sunken">
            {t.onboarding.skip}
          </button>
        </header>
        <h2 id={titleId} ref={headingRef} tabIndex={-1} className="text-xl font-black tracking-tight focus:outline-none">
          {t.nav[title]}
        </h2>
        <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-muted">
          {t.featureTour[target]}
        </p>
        <footer className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {index > 0 && (
            <button type="button" onClick={() => setIndex(index - 1)} className="me-auto min-h-11 rounded-full px-3 text-xs font-bold text-muted hover:bg-sunken">
              {t.onboarding.back}
            </button>
          )}
          <button
            type="button"
            onClick={() => last ? finish() : setIndex(index + 1)}
            className={`${primaryButton} h-11 min-w-32 basis-auto text-sm sm:w-auto`}
          >
            {last ? t.featureTour.done : t.featureTour.next}
            {last ? <Check size={16} weight="bold" aria-hidden /> : <ArrowRight size={16} weight="bold" className="rtl:rotate-180" aria-hidden />}
          </button>
        </footer>
        {last && (
          <button
            type="button"
            onClick={() => {
              markOnboardingSeen();
              openSheet({ type: "add" });
            }}
            className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-bold text-brand-ink hover:bg-brand-soft"
          >
            <Plus size={16} weight="bold" aria-hidden />
            {t.onboarding.start}
          </button>
        )}
      </section>
    </dialog>
  );
}
