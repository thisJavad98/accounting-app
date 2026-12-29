import { DongApiError } from "./dong-api";

const NO_REFRESH = new Set(["/auth/login", "/auth/signup", "/auth/refresh"]);

let orgRefresh: Promise<boolean> | null = null;

async function parse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = data.error ?? (response.status === 429 ? "rate_limited" : "request_failed");
    throw new DongApiError(response.status, code);
  }
  return data;
}

function refreshOrgSession() {
  if (orgRefresh) return orgRefresh;
  const pending = fetch("/api/backend/org/auth/refresh", { method: "POST", credentials: "include" })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      orgRefresh = null;
    });
  orgRefresh = pending;
  return pending;
}

async function send(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return fetch(`/api/backend/org${path}`, { ...init, headers, credentials: "include" });
}

/** Calls the organization API with the cafe session cookie and refresh handling. */
export async function orgFetch(path: string, init: RequestInit = {}) {
  try {
    let response = await send(path, init);
    const route = path.split("?")[0] ?? path;
    if (response.status === 401 && !NO_REFRESH.has(route)) {
      const refreshed = await refreshOrgSession();
      if (refreshed) response = await send(path, init);
    }
    return parse(response);
  } catch (error) {
    if (error instanceof DongApiError) throw error;
    throw new DongApiError(0, "request_failed");
  }
}

/** Calls the customer group API with the guest member token for one group. */
export async function orgMemberFetch(groupId: string, token: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-org-member-token", token);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  try {
    const response = await fetch(`/api/backend/org/member/groups/${groupId}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
    return parse(response);
  } catch (error) {
    if (error instanceof DongApiError) throw error;
    throw new DongApiError(0, "request_failed");
  }
}

const MEMBER_KEY = "dakhl:org-member:";

export type PlusGroupSummary = {
  id: string;
  name: string;
  cafeName: string;
  joinedAt: string;
  memberCount: number;
};

/** Reuse the device memberships created by both old and new Plus invites. */
export async function listPlusGroups(groupId?: string): Promise<PlusGroupSummary[]> {
  const tokens: string[] = [];
  const storage = window.localStorage;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(MEMBER_KEY) || (groupId && key !== MEMBER_KEY + groupId)) continue;
    const token = storage.getItem(key);
    if (token && /^[a-f0-9]{48}$/.test(token)) tokens.push(token);
  }
  const groups: PlusGroupSummary[] = [];
  for (let i = 0; i < tokens.length; i += 100) {
    const data = await orgFetch("/member/groups", {
      method: "POST",
      body: JSON.stringify({ tokens: tokens.slice(i, i + 100) }),
    });
    groups.push(...data.groups);
  }
  return groups.sort((a, b) => Date.parse(b.joinedAt) - Date.parse(a.joinedAt));
}

export function readMemberToken(groupId: string) {
  try {
    return window.localStorage.getItem(`${MEMBER_KEY}${groupId}`);
  } catch {
    return null;
  }
}

export function saveMemberToken(groupId: string, token: string) {
  try {
    window.localStorage.setItem(`${MEMBER_KEY}${groupId}`, token);
  } catch {
    // Storage can be unavailable in private mode; the current session still works.
  }
}

export function orgReceiptFileUrl(receiptId: string, memberToken?: string) {
  const query = memberToken ? `?m=${encodeURIComponent(memberToken)}` : "";
  return `/api/backend/files/org-receipts/${encodeURIComponent(receiptId)}${query}`;
}

export function orgPaymentReceiptUrl(requestId: string) {
  return `/api/backend/files/org-payment-receipts/${encodeURIComponent(requestId)}`;
}
