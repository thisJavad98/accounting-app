export type DongUser = {
  id: string;
  phone: string;
  nickname: string;
  hasAvatar: boolean;
  termsAccepted: boolean;
  welcomeMessage?: string;
};

export class DongApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const NO_REFRESH = new Set(["/auth/login", "/auth/signup", "/auth/refresh", "/admin/login", "/admin/refresh"]);

let userRefresh: Promise<boolean> | null = null;
let adminRefresh: Promise<boolean> | null = null;

async function parse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = data.error ?? (response.status === 429 ? "rate_limited" : "request_failed");
    throw new DongApiError(response.status, code);
  }
  return data;
}

function refreshSession(admin: boolean) {
  const current = admin ? adminRefresh : userRefresh;
  if (current) return current;
  const pending = fetch(admin ? "/api/backend/admin/refresh" : "/api/backend/auth/refresh", {
    method: "POST",
    credentials: "include",
  }).then((response) => response.ok).catch(() => false).finally(() => {
    if (admin) adminRefresh = null;
    else userRefresh = null;
  });
  if (admin) adminRefresh = pending;
  else userRefresh = pending;
  return pending;
}

async function send(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return fetch(`/api/backend${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
}

export async function dongFetch(path: string, init: RequestInit = {}) {
  try {
    let response = await send(path, init);
    const route = path.split("?")[0] ?? path;
    if (response.status === 401 && !NO_REFRESH.has(route)) {
      const refreshed = await refreshSession(route.startsWith("/admin"));
      if (refreshed) response = await send(path, init);
    }
    return parse(response);
  } catch (error) {
    if (error instanceof DongApiError) throw error;
    throw new DongApiError(0, "request_failed");
  }
}

export function fileUrl(path: string) {
  return `/api/backend${path}`;
}

export const DONG_UNREAD_EVENT = "dakhl:dong-unread";

export function notifyDongUnread() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(DONG_UNREAD_EVENT));
}
