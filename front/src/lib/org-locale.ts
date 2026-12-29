"use client";

import { useSyncExternalStore } from "react";
import type { Locale } from "./types";

function subscribe(callback: () => void) {
  window.addEventListener("dakhl:locale", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("dakhl:locale", callback);
    window.removeEventListener("focus", callback);
  };
}

function readLocale(): Locale {
  const match = document.cookie.match(/(?:^|; )dk_lang=(en|fa)/);
  return match?.[1] === "en" ? "en" : "fa";
}

/** Reads the saved Dakhl language for standalone organization pages. */
export function useOrgLocale(): Locale {
  return useSyncExternalStore(subscribe, readLocale, () => "fa");
}
