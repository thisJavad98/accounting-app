import { resolveEntitlement, type Entitlement } from "./entitlements";
import { plusCookieSecret } from "./plus-config";

export const PLUS_COOKIE = "dk_plus";

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index++) bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

function encodePayload(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodePayload(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

async function hmac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return bytesToHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
}

function timingSafeEqual(left: string, right: string): boolean {
  const a = hexToBytes(left);
  const b = hexToBytes(right);
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index++) diff |= a[index] ^ b[index];
  return diff === 0;
}

export async function signEntitlementCookie(entitlement: Entitlement, secret = plusCookieSecret()): Promise<string | null> {
  if (!secret) return null;
  const payload = encodePayload(JSON.stringify(entitlement));
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function readEntitlementCookie(value: string | undefined, now = Date.now(), secret = plusCookieSecret()): Promise<Entitlement | null> {
  if (!value || !secret) return null;
  const [payload, mac] = value.split(".");
  if (!payload || !mac) return null;
  if (!timingSafeEqual(mac, await hmac(secret, payload))) return null;
  try {
    const parsed = JSON.parse(decodePayload(payload)) as Entitlement;
    if (!parsed || typeof parsed.status !== "string") return null;
    return resolveEntitlement(parsed, now);
  } catch {
    return null;
  }
}
