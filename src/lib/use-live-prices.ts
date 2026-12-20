"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { LivePriceItem, LivePrices } from "./tgju";
import type { Currency } from "./types";

const CACHE_KEY = "dk_market_prices_v1";
const FRESH_FOR = 60_000;
const STALE_AFTER = 5 * FRESH_FOR;

type PricesState = { prices: LivePrices | null; loading: boolean; error: boolean; stale: boolean };
const INITIAL: PricesState = { prices: null, loading: true, error: false, stale: false };
let state = INITIAL;
let pending: Promise<void> | null = null;
let lastCheck = 0;
const listeners = new Set<() => void>();

function item(value: unknown): value is LivePriceItem {
  if (!value || typeof value !== "object") return false;
  const quote = value as LivePriceItem;
  return Number.isFinite(quote.value) && quote.value > 0 && Number.isFinite(quote.change) &&
    Number.isFinite(quote.changePct) && ["up", "down", "flat"].includes(quote.direction) &&
    (quote.updatedAt === null || typeof quote.updatedAt === "string");
}

function isLivePrices(value: unknown): value is LivePrices {
  if (!value || typeof value !== "object") return false;
  const p = value as LivePrices;
  return item(p.usdItem) && p.usd === p.usdItem.value && item(p.usdtItem) && p.usdt === p.usdtItem.value &&
    item(p.gold18Item) && p.gold18 === p.gold18Item.value && Number.isSafeInteger(p.fetchedAt) && p.fetchedAt > 0 &&
    Array.isArray(p.ticker) && p.ticker.every((entry) => entry && item(entry.item) &&
      ["app", "usd"].includes(entry.format) && ["gold18", "usd", "usdt", "coin", "mesghal", "ounce"].includes(entry.id));
}

function readPrices(): LivePrices | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLivePrices(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function publish(prices: LivePrices | null, loading: boolean, error: boolean) {
  state = {
    prices, loading, error,
    stale: !!prices && (!!prices.stale || error || !navigator.onLine || Date.now() - prices.fetchedAt > STALE_AFTER),
  };
  listeners.forEach((listener) => listener());
}

function load(force = false) {
  if (pending) return pending;
  if (!force && Date.now() - lastCheck < FRESH_FOR) return;
  lastCheck = Date.now();
  const cached = state.prices ?? readPrices();
  if (!navigator.onLine) {
    publish(cached, false, true);
    return;
  }
  publish(cached, true, false);
  pending = (async () => {
    try {
      const response = await fetch("/api/prices?currency=IRR", {
        credentials: "omit", signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error("Market unavailable");
      const data: unknown = await response.json();
      if (!isLivePrices(data)) throw new Error("Invalid market response");
      const latest = cached && data.fetchedAt < cached.fetchedAt ? { ...cached, stale: true } : data;
      try { localStorage.setItem(CACHE_KEY, JSON.stringify(latest)); } catch { /* Quota is shared with this origin. */ }
      publish(latest, false, false);
    } catch {
      publish(cached, false, true);
    } finally {
      pending = null;
    }
  })();
  return pending;
}

function refresh() { void load(true); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const getSnapshot = () => state;
const getServerSnapshot = () => INITIAL;

function scalePrices(prices: LivePrices, scale: number): LivePrices {
  const convert = (quote: LivePriceItem) => ({ ...quote, value: quote.value * scale, change: quote.change * scale });
  return {
    ...prices,
    usd: prices.usd * scale, usdt: prices.usdt * scale, gold18: prices.gold18 * scale,
    usdItem: convert(prices.usdItem), usdtItem: convert(prices.usdtItem), gold18Item: convert(prices.gold18Item),
    ticker: prices.ticker.map((entry) => entry.format === "app" ? { ...entry, item: convert(entry.item) } : entry),
  };
}

function roundQuote(quote: LivePriceItem, digits: number): LivePriceItem {
  const scale = 10 ** digits;
  return { ...quote, value: Math.round(quote.value * scale) / scale, change: Math.round(quote.change * scale) / scale };
}

function roundPrices(prices: LivePrices, digits: number): LivePrices {
  return {
    ...prices,
    usd: roundQuote(prices.usdItem, digits).value,
    usdt: roundQuote(prices.usdtItem, digits).value,
    gold18: roundQuote(prices.gold18Item, digits).value,
    usdItem: roundQuote(prices.usdItem, digits),
    usdtItem: roundQuote(prices.usdtItem, digits),
    gold18Item: roundQuote(prices.gold18Item, digits),
    ticker: prices.ticker.map((entry) => entry.format === "app" ? { ...entry, item: roundQuote(entry.item, digits) } : entry),
  };
}

function toDisplayPrices(prices: LivePrices, currency: Currency): LivePrices {
  if (currency === "IRR") return roundPrices(prices, 0);
  if (currency === "USD") return prices.usd > 0 ? roundPrices(scalePrices(prices, 1 / prices.usd), 2) : prices;
  return roundPrices(scalePrices(prices, 0.1), 0);
}

export function useLivePrices(currency: Currency): PricesState & { currency: Currency; irrPerUsd: number | null; refresh: () => void } {
  const shared = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const display = currency === "EUR" ? "IRT" : currency;
  const prices = useMemo(() => shared.prices ? toDisplayPrices(shared.prices, display) : shared.prices, [display, shared.prices]);
  const irrPerUsd = shared.prices?.usd ?? null;

  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible") void load(); };
    const offline = () => publish(state.prices ?? readPrices(), false, true);
    const timer = window.setInterval(check, FRESH_FOR);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    check();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, []);
  return { ...shared, prices, currency: display, irrPerUsd, refresh };
}
