import { FREE_ENTITLEMENT, resolveEntitlement, type Entitlement } from "./entitlements";
import { OFFLINE_ENTITLEMENT_MS } from "./plus-config";

const DB_NAME = "dakhl-plus";
const STORE = "entitlement";
const KEY = "current";

type CachedEntitlement = Entitlement & { mac: string };

function openPlusDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, 1);
    opening.onupgradeneeded = () => {
      if (!opening.result.objectStoreNames.contains(STORE)) opening.result.createObjectStore(STORE);
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
}

async function deviceKey(): Promise<CryptoKey> {
  const db = await openPlusDb();
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get("device-key");
    request.onsuccess = () => resolve(request.result as CryptoKey | undefined);
    request.onerror = () => reject(request.error);
  });
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(key, "device-key");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return key;
}

async function macFor(payload: Entitlement): Promise<string> {
  const key = await deviceKey();
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(JSON.stringify(payload)));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function readCachedEntitlement(now = Date.now()): Promise<Entitlement> {
  try {
    const db = await openPlusDb();
    const cached = await new Promise<CachedEntitlement | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result as CachedEntitlement | undefined);
      request.onerror = () => reject(request.error);
    });
    if (!cached?.mac) return FREE_ENTITLEMENT;
    const { mac, ...payload } = cached;
    if (mac !== await macFor(payload)) return { status: "verification-unavailable" };
    const resolved = resolveEntitlement(payload, now);
    if (resolved.status === "plus-active" && payload.verifiedAt && now - payload.verifiedAt > OFFLINE_ENTITLEMENT_MS) {
      return { ...resolved, status: "verification-unavailable" };
    }
    return resolved;
  } catch {
    return { status: "verification-unavailable" };
  }
}

export async function writeCachedEntitlement(entitlement: Entitlement): Promise<void> {
  const payload = { ...entitlement, verifiedAt: entitlement.verifiedAt ?? Date.now() };
  const mac = await macFor(payload);
  const db = await openPlusDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ ...payload, mac }, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function refreshEntitlement(): Promise<Entitlement> {
  try {
    const response = await fetch("/api/plus/status", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) return readCachedEntitlement();
    const body = await response.json() as Entitlement;
    if (!body || typeof body.status !== "string") return { status: "verification-unavailable" };
    await writeCachedEntitlement({ ...body, verifiedAt: Date.now() });
    return resolveEntitlement(body);
  } catch {
    return readCachedEntitlement();
  }
}
