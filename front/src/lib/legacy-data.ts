import { inflateSync } from "fflate";
import { isBuiltinCategory, isCustomCategoryId, parseCustomCategories, parseFavoriteCategories } from "./categories";
import { isCurrency, RecordError, validateHolding, validateTransaction } from "./records";
import type { PortfolioHolding } from "./portfolio";
import type { Currency, Settings, Transaction } from "./types";

export const LEGACY_KEYS = ["dk_tn", "dk_t0", "dk_t1", "dk_t2", "dk_sav", "dk_cur", "dk_cat", "dk_fav", "dk_theme", "dk_lang"] as const;
const RETAINED_KEYS = ["dk_lang", "dk_theme"];
const TRANSACTION_KINDS = ["expense", "income", "transfer"] as const;
const HOLDING_KINDS = ["cash", "gold", "usd", "usdt"] as const;

export type MigrationIssue = { entity: "transactions" | "holdings" | "preferences" | "cookies"; position?: number; reason: string };

export function legacyCookies(header: string): Record<string, string> {
  const pairs = header.split(/;\s*/).flatMap((part) => {
    const split = part.indexOf("=");
    return split > 0 ? [[part.slice(0, split), part.slice(split + 1)] as const] : [];
  });
  const known = new Map(pairs);
  return Object.fromEntries(LEGACY_KEYS.flatMap((name) => known.has(name) ? [[name, known.get(name)!]] : []));
}

export function clearMigratedCookies(cookies: Record<string, string>) {
  const current = legacyCookies(document.cookie);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  for (const key of LEGACY_KEYS) {
    if (RETAINED_KEYS.includes(key) || !(key in cookies) || current[key] !== cookies[key]) continue;
    document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
}

export function readLegacySettings(cookies: Record<string, string>): Settings {
  const customCategories = parseCustomCategories(cookies.dk_cat);
  return {
    locale: cookies.dk_lang === "en" ? "en" : "fa",
    theme: cookies.dk_theme === "light" || cookies.dk_theme === "dark" ? cookies.dk_theme : "system",
    currency: isCurrency(cookies.dk_cur) && cookies.dk_cur !== "EUR" ? cookies.dk_cur : "IRT",
    customCategories,
    favoriteCategories: parseFavoriteCategories(cookies.dk_fav, customCategories),
  };
}

export function writeAppearance(settings: Pick<Settings, "locale" | "theme">) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const attrs = `Path=/; Max-Age=34560000; SameSite=Lax${secure}`;
  document.cookie = `dk_lang=${settings.locale}; ${attrs}`;
  document.cookie = `dk_theme=${settings.theme}; ${attrs}`;
}

function decodeList(payload: string): unknown[] {
  const compressed = payload.startsWith("z");
  const bytes = Uint8Array.from(atob(compressed ? payload.slice(1) : payload), (char) => char.charCodeAt(0));
  // Cap inflation for malformed payloads. A valid legacy payload was limited to three small cookies.
  const data = compressed ? inflateSync(bytes, { out: new Uint8Array(4 * 1024 * 1024) }) : bytes;
  const list: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  if (!Array.isArray(list)) throw new RecordError("invalid");
  return list;
}

export function legacyTransaction(raw: unknown, currency: Currency): Transaction {
  if (!Array.isArray(raw)) {
    if (raw && typeof raw === "object") {
      const row = raw as Record<string, unknown>;
      return validateTransaction({ title: "", note: "", bank: "", category: "other", balance: null, ...row }, currency);
    }
    throw new RecordError("invalid");
  }
  if (raw.length < 8 || raw.length > 12) throw new RecordError("invalid");
  const [id, code, amount, at, title, note, category, bank, balance, unnecessary, fromAccount, toAccount] = raw;
  const kind = typeof code === "number" ? TRANSACTION_KINDS[code] : code;
  if (unnecessary !== undefined && ![0, 1, true, false].includes(unnecessary)) throw new RecordError("invalid");
  return validateTransaction({
    id, kind, amount, at: typeof at === "number" ? at * 1000 : at,
    title: title ?? "", note: note ?? "", category, bank: bank ?? "", balance: balance ?? null,
    unnecessary: unnecessary === true || unnecessary === 1,
    fromAccount, toAccount,
  }, currency);
}

function legacyHolding(raw: unknown, currency: Currency): PortfolioHolding {
  if (!Array.isArray(raw) || raw.length < 5 || raw.length > 8) throw new RecordError("invalid");
  const [id, code, quantity, costBasis, at, buyUnitPrice, soot, note] = raw;
  const kind = typeof code === "number" ? HOLDING_KINDS[code] : code;
  return validateHolding({
    id, kind, quantity, costBasis, at: typeof at === "number" ? at * 1000 : at,
    buyUnitPrice: buyUnitPrice === null ? undefined : buyUnitPrice,
    soot: kind === "gold" ? (soot ?? 1000) : undefined,
    note,
  }, currency);
}

export function prepareLegacy(cookies: Record<string, string>) {
  const settings = readLegacySettings(cookies);
  const issues: MigrationIssue[] = [];
  function parse<T extends { id: string }>(
    entity: "transactions" | "holdings", getRaw: () => unknown[], decode: (raw: unknown) => T,
  ) {
    const result = new Map<string, T>();
    let rows: unknown[];
    try {
      rows = getRaw();
    } catch {
      issues.push({ entity, reason: "unreadable-payload" });
      return [];
    }
    rows.forEach((row, position) => {
      try {
        const decoded = decode(row);
        const previous = result.get(decoded.id);
        if (!previous) result.set(decoded.id, decoded);
        else if (JSON.stringify(previous) !== JSON.stringify(decoded)) {
          issues.push({ entity, position, reason: "conflicting-id" });
        }
      } catch {
        issues.push({ entity, position, reason: "invalid-record" });
      }
    });
    return [...result.values()];
  }

  const knownCurrency = cookies.dk_cur === undefined || isCurrency(cookies.dk_cur);
  const transactions = parse("transactions", () => {
    const chunks = ["dk_t0", "dk_t1", "dk_t2"];
    const declared = cookies.dk_tn;
    if (declared === undefined && !chunks.some((key) => key in cookies)) return [];
    if (!/^[0-3]$/.test(declared ?? "") || chunks.some((key, index) => !!cookies[key] !== (index < Number(declared)))) {
      throw new RecordError("invalid");
    }
    if (declared === "0") return [];
    return decodeList(chunks.slice(0, Number(declared)).map((key) => cookies[key]).join(""));
  }, (raw) => {
    if (!knownCurrency) throw new RecordError("invalid");
    const tx = legacyTransaction(raw, settings.currency);
    if (!isBuiltinCategory(tx.category) && !isCustomCategoryId(tx.category)) throw new RecordError("invalid");
    return tx;
  });
  const holdings = parse("holdings", () => cookies.dk_sav === undefined ? [] : decodeList(cookies.dk_sav),
    (raw) => {
      if (!knownCurrency) throw new RecordError("invalid");
      return legacyHolding(raw, settings.currency);
    });

  if ((cookies.dk_cur !== undefined && !isCurrency(cookies.dk_cur)) ||
      (cookies.dk_lang !== undefined && !["fa", "en"].includes(cookies.dk_lang)) ||
      (cookies.dk_theme !== undefined && !["light", "dark", "system"].includes(cookies.dk_theme)) ||
      (cookies.dk_cat && cookies.dk_cat.split("&").filter(Boolean).length !== settings.customCategories.length)) {
    issues.push({ entity: "preferences", reason: "invalid-preferences" });
  }
  const known = new Set(settings.customCategories.map(({ id }) => id));
  for (const tx of transactions) {
    if (isBuiltinCategory(tx.category) || known.has(tx.category)) continue;
    settings.customCategories.push({ id: tx.category, name: tx.category });
    known.add(tx.category);
    issues.push({ entity: "preferences", reason: "recovered-category-id" });
  }
  if (cookies.dk_fav && cookies.dk_fav.split(",").filter(Boolean).length !== settings.favoriteCategories.length) {
    issues.push({ entity: "preferences", reason: "invalid-favorites" });
  }
  return { settings, transactions, holdings, issues };
}
