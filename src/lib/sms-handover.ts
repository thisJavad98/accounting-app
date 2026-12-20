import { MAX_SMS_LENGTH } from "./sms/normalize";
import { SMS_IMPORT_PATH } from "./sms/connection";

export type SmsHandover =
  | { type: "clipboard" | "legacy-query" | "invalid" }
  | { type: "fragment"; raw: string };

export function consumeSmsHandover(): SmsHandover | null {
  const url = new URL(location.href);
  const legacyQuery = url.hash === "#legacy-sms" || url.searchParams.has("sms") || url.searchParams.has("text") ||
    (["/", "/app", "/app/", SMS_IMPORT_PATH].includes(url.pathname) && url.searchParams.has("title")) ||
    document.documentElement.dataset.legacySms === "1";
  const fragment = /^#(?:[^#&]+&)*sms=/.test(url.hash);
  const clipboard = url.hash === "#paste-sms";
  if (!legacyQuery && !clipboard && !fragment) return null;

  // Clear old links before decoding their payloads. Official Shortcut URLs carry no SMS.
  const encoded = fragment && url.hash.length <= MAX_SMS_LENGTH * 12 ? url.hash : null;
  delete document.documentElement.dataset.legacySms;
  for (const key of ["sms", "text", "title"]) url.searchParams.delete(key);
  if (fragment || clipboard || url.hash === "#legacy-sms") url.hash = "";
  history.replaceState(history.state, "", url.href);

  if (legacyQuery) return { type: "legacy-query" };
  if (fragment) {
    const raw = encoded ? new URLSearchParams(encoded.slice(1)).get("sms") : null;
    return raw && raw.length <= MAX_SMS_LENGTH ? { type: "fragment", raw } : { type: "invalid" };
  }
  return { type: "clipboard" };
}
