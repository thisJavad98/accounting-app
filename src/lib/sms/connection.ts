import { parseBankSms } from "../sms-parser";

export const SMS_IMPORT_PATH = "/app/sms-import";
export const SHORTCUT_VERSION = "1.2.0";
export const CONNECTION_MARKER = "DAKHL SMS TEST";
export const CONNECTION_SAMPLE = "بانک ملت\nبرداشت: ۲٬۶۰۰٬۰۰۰ ریال\nحساب: ****۰۰۰۰\n۱۴۰۵/۰۱/۰۱ ۱۰:۳۰\n" + CONNECTION_MARKER;
export function hasConnectionMarker(raw: string) {
  return raw.split(/\r?\n/).some((line) => line.trim().toUpperCase() === CONNECTION_MARKER);
}
export type ConnectionResult = "success" | "partial" | "failed";
export type ShortcutStatus = {
  test?: ConnectionResult;
  version?: string;
  lastImport?: number;
};

export function shortcutConfig(url: string | undefined, version: string | undefined) {
  // Apple shares these as an unadorned HTTPS iCloud Shortcuts link.
  const link = /^https:\/\/www\.icloud\.com\/shortcuts\/[a-f0-9]{32}$/i.test(url ?? "") ? url! : null;
  const release = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version ?? "") ? version! : null;
  return { link, version: link && release ? release : null };
}

export const officialShortcut = shortcutConfig(
  process.env.NEXT_PUBLIC_DAKHL_SHORTCUT_URL,
  process.env.NEXT_PUBLIC_DAKHL_SHORTCUT_VERSION,
);

export function shortcutOpensHomeScreen(version: string | null) {
  return !!version && !newerShortcut("1.1.0", version);
}

export function newerShortcut(latest: string, current: string): boolean {
  const versions = [latest, current].map((version) => version.split(".").map(Number));
  for (let i = 0; i < 3; i++) {
    if (versions[0][i] !== versions[1][i]) return versions[0][i] > versions[1][i];
  }
  return false;
}

export function testSmsConnection(raw: string): ConnectionResult {
  const result = parseBankSms(raw);
  if (!result) return "failed";
  const sampleCorrect = result.bankId === "mellat" && result.kind === "expense" &&
    result.currency === "IRR" && result.amountMinor === 2_600_000 && result.amountToman === 260_000 &&
    result.writtenDate === "1405/01/01" && result.at !== null && result.clock === "10:30";
  return sampleCorrect ? "success" : "partial";
}

const STATUS_KEY = "dakhl:shortcut:v1";

export function readShortcutStatus(): ShortcutStatus {
  try {
    const data = JSON.parse(localStorage.getItem(STATUS_KEY) ?? "null");
    return {
      test: ["success", "partial", "failed"].includes(data?.test) ? data.test : undefined,
      version: typeof data?.version === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(data.version) ? data.version : undefined,
      lastImport: Number.isSafeInteger(data?.lastImport) && data.lastImport > 0 && data.lastImport <= Date.now() ? data.lastImport : undefined,
    };
  } catch {
    return {};
  }
}

export function writeShortcutStatus(patch: Partial<ShortcutStatus>) {
  try {
    localStorage.setItem(STATUS_KEY, JSON.stringify({ ...readShortcutStatus(), ...patch }));
    window.dispatchEvent(new Event(STATUS_KEY));
  } catch {
    // The import flow can still run when local preferences are unavailable.
  }
}

export function subscribeShortcutStatus(listener: () => void) {
  window.addEventListener(STATUS_KEY, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(STATUS_KEY, listener);
    window.removeEventListener("storage", listener);
  };
}
