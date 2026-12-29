import { SITE_URL } from "./site";

const PENDING_INVITE_KEY = "dakhl:pending-group-invite";
const TOKEN = /^[a-f0-9]{36}$/i;

export function groupInvitePath(token: string, join = false) {
  return `/app/dong/join/${token}${join ? "?join=1" : ""}`;
}

type Invite = { kind: "dong" | "plus"; token: string };

export function inviteDestination(invite: Invite) {
  return invite.kind === "plus" ? `/app/dong/plus/join/${invite.token}` : groupInvitePath(invite.token, true);
}

export function parseGroupInvite(text: string, origin = SITE_URL): Invite | null {
  const candidates = text.trim().startsWith("/") ? [text.trim()] : text.match(/https?:\/\/[^\s<>"']+/g) ?? [];
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.replace(/[).,،؛]+$/, ""), origin);
      if (![new URL(origin).origin, SITE_URL].includes(url.origin) || url.username || url.password) continue;
      const match = url.pathname.match(/^\/(app\/dong|app\/dong\/plus|plus|org)\/join\/([a-f0-9]{36})\/?$/i);
      if (match) return { kind: match[1].toLowerCase() === "app/dong" ? "dong" : "plus", token: match[2].toLowerCase() };
    } catch { /* Continue looking for a valid invite in shared text. */ }
  }
  return null;
}

export function rememberGroupInvite(token: string, join = false) {
  if (!TOKEN.test(token)) return;
  try { localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ token, join, expiresAt: Date.now() + 86400000 })); }
  catch { /* The invite URL and clipboard remain available when storage is blocked. */ }
}

export function pendingGroupInvite(): { token: string; join: boolean } | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_INVITE_KEY) ?? "null");
    if (value && typeof value.token === "string" && TOKEN.test(value.token) && typeof value.expiresAt === "number" && value.expiresAt > Date.now()) {
      return { token: value.token, join: value.join === true };
    }
  } catch { /* No pending invite when storage is unavailable or invalid. */ }
  return null;
}

export function clearPendingGroupInvite() {
  try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* Storage can be disabled. */ }
}
