export type DongUser = { id: string; phone: string; nickname: string; hasAvatar: boolean };

export class DongApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function parse(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = data.error ?? (response.status === 429 ? "rate_limited" : "request_failed");
    throw new DongApiError(response.status, code);
  }
  return data;
}

export async function dongFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  try {
    const response = await fetch(`/api/backend${path}`, {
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

export function fileUrl(path: string) {
  return `/api/backend${path}`;
}

export const DONG_UNREAD_EVENT = "dakhl:dong-unread";

export function notifyDongUnread() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(DONG_UNREAD_EVENT));
}
