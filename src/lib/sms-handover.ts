export function needsClipboardHandover(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && (
    "standalone" in navigator ? navigator.standalone === true : matchMedia("(display-mode: standalone)").matches
  );
}

export type SmsHandover =
  | { type: "clipboard" | "legacy-query" }
  | { type: "fragment"; raw: string };

/** Consume browser-local handoffs once. Old query-based payloads are discarded. */
export function consumeSmsHandover(): SmsHandover | null {
  const url = new URL(location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const legacyQuery = url.hash === "#legacy-sms" || url.searchParams.has("sms") || url.searchParams.has("text") ||
    (["/", "/app", "/app/"].includes(url.pathname) && url.searchParams.has("title")) ||
    document.documentElement.dataset.legacySms === "1";
  const raw = hash.get("sms");
  const clipboard = url.hash === "#paste-sms";
  if (!legacyQuery && !clipboard && raw === null) return null;

  delete document.documentElement.dataset.legacySms;
  for (const key of ["sms", "text", "title"]) url.searchParams.delete(key);
  if (raw !== null || clipboard || url.hash === "#legacy-sms") url.hash = "";
  history.replaceState(history.state, "", url.href);

  if (legacyQuery) return { type: "legacy-query" };
  if (raw) return { type: "fragment", raw };
  return { type: "clipboard" };
}
