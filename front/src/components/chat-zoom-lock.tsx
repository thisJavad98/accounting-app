"use client";

import { useEffect } from "react";

const LOCKED_VIEWPORT = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
const MOBILE_QUERY = "(any-pointer: coarse)";

function viewportMeta() {
  return document.querySelector('meta[name="viewport"]');
}

/** Keeps the open Dongi chat tab from pinch, double-tap, or focus zoom on a phone. */
export function ChatZoomLock() {
  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    let release: (() => void) | undefined;

    const lock = () => {
      release?.();
      release = undefined;
      if (!media.matches) return;

      const meta = viewportMeta();
      const previous = meta?.getAttribute("content") ?? "";
      const root = document.documentElement;
      let lastTouchEnd = 0;

      const applyViewport = () => {
        const node = viewportMeta();
        if (node && node.getAttribute("content") !== LOCKED_VIEWPORT) {
          node.setAttribute("content", LOCKED_VIEWPORT);
        }
      };

      const prevent = (event: Event) => {
        event.preventDefault();
      };

      const preventPinch = (event: TouchEvent) => {
        if (event.touches.length > 1) event.preventDefault();
      };

      const preventDoubleTap = (event: TouchEvent) => {
        const target = event.target;
        if (target instanceof Element && target.closest("input, textarea, select, [contenteditable='true']")) {
          lastTouchEnd = Date.now();
          return;
        }
        const now = Date.now();
        if (now - lastTouchEnd <= 320) event.preventDefault();
        lastTouchEnd = now;
      };

      applyViewport();
      root.dataset.chatZoomLock = "1";

      const observer = new MutationObserver(applyViewport);
      observer.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ["content"] });

      document.addEventListener("gesturestart", prevent, { passive: false });
      document.addEventListener("gesturechange", prevent, { passive: false });
      document.addEventListener("gestureend", prevent, { passive: false });
      document.addEventListener("touchmove", preventPinch, { passive: false });
      document.addEventListener("touchend", preventDoubleTap, { passive: false });

      release = () => {
        observer.disconnect();
        document.removeEventListener("gesturestart", prevent);
        document.removeEventListener("gesturechange", prevent);
        document.removeEventListener("gestureend", prevent);
        document.removeEventListener("touchmove", preventPinch);
        document.removeEventListener("touchend", preventDoubleTap);
        delete root.dataset.chatZoomLock;
        const node = viewportMeta();
        if (node) node.setAttribute("content", previous || "width=device-width, initial-scale=1, viewport-fit=cover");
      };
    };

    lock();
    media.addEventListener("change", lock);
    return () => {
      media.removeEventListener("change", lock);
      release?.();
    };
  }, []);

  return null;
}
