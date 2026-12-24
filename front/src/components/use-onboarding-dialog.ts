"use client";

import { useEffect, useRef } from "react";
import { lockBodyScroll, unlockBodyScroll } from "@/lib/body-scroll-lock";

export function useOnboardingDialog(step: number) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    dialog.showModal();
    lockBodyScroll();
    return () => {
      dialog.close();
      unlockBodyScroll();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    dialogRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  return { dialogRef, headingRef };
}
