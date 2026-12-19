"use client";

import { X } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { lockBodyScroll, unlockBodyScroll } from "@/lib/body-scroll-lock";
import { useStore } from "./store";

const openDialogs: { element: HTMLElement; restore: HTMLElement | null }[] = [];

function focusable(dialog: HTMLElement) {
  return [...dialog.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]")]
    .filter((element) => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0);
}

export function Sheet({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useStore();
  const reduce = useReducedMotion();
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  const dialogRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [trigger] = useState(() => typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const overlay = overlayRef.current;
    if (!dialog || !overlay) return;
    const parent = openDialogs.at(-1);
    const entry = { element: dialog, restore: parent?.element.contains(trigger) ? parent.restore : trigger };
    openDialogs.push(entry);
    const isTop = () => openDialogs.at(-1) === entry;
    const viewport = window.visualViewport;
    const syncViewport = () => {
      if (!viewport) return;
      overlay.style.height = `${viewport.height}px`;
      overlay.style.top = `${viewport.offsetTop}px`;
    };
    const onKey = (event: KeyboardEvent) => {
      if (!isTop() || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === "Tab") {
        const items = focusable(dialog);
        const first = items[0] ?? dialog;
        const last = items.at(-1) ?? dialog;
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const keepFocus = (event: FocusEvent) => {
      if (isTop() && event.target instanceof Node && !dialog.contains(event.target)) dialog.focus({ preventScroll: true });
    };
    lockBodyScroll();
    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    if (!dialog.contains(document.activeElement)) {
      (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog).focus({ preventScroll: true });
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("focusin", keepFocus);
    return () => {
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("focusin", keepFocus);
      const restore = isTop();
      const index = openDialogs.indexOf(entry);
      if (index >= 0) openDialogs.splice(index, 1);
      unlockBodyScroll();
      if (restore) {
        const next = openDialogs.at(-1)?.element;
        const target = next ?? (entry.restore?.isConnected ? entry.restore : null);
        target?.focus({ preventScroll: true });
      }
    };
  }, [trigger]);

  return (
    <div ref={overlayRef} className="fixed inset-x-0 top-0 z-40 flex h-dvh items-end justify-center">
      <motion.button
        type="button"
        aria-label={t.close}
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-zinc-950/45"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? `${titleId}-description` : undefined}
        tabIndex={-1}
        className="relative flex max-h-[94%] w-full max-w-[440px] min-h-0 flex-col rounded-t-[24px] bg-surface outline-none shadow-[0_-20px_60px_-20px_rgb(var(--shadow)/0.35)]"
        initial={reduce ? { opacity: 0 } : { y: "100%" }}
        animate={reduce ? { opacity: 1 } : { y: 0 }}
        exit={reduce ? { opacity: 0 } : { y: "100%" }}
        transition={{ type: "spring", stiffness: 340, damping: 34 }}
      >
        <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-line" aria-hidden />
        <header className="flex shrink-0 items-start gap-3 px-5 pt-4 pb-2">
          <div className="flex flex-1 flex-col gap-1">
            <h2 id={titleId} className="text-xl font-bold tracking-tight">
              {title}
            </h2>
            {description && <p id={`${titleId}-description`} className="text-sm leading-relaxed text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="-me-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken active:scale-95"
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-2 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
          {children}
        </div>
      </motion.div>
    </div>
  );
}
