const CACHE = "dakhl-shell-2026-12-30-assist-voices-v2";
const SHELL = [
  "/app",
  "/app/transactions",
  "/app/sms-import",
  "/app/month",
  "/app/reports",
  "/app/reports/offline-shell",
  "/app/reports/savings",
  "/app/reports/prices",
  "/app/settings",
  "/app/settings/spending",
  "/app/categories",
  "/app/settings/sms-ios",
];
const CAT_LINES = ["hello", "back", "bye", "logged", "good", "watch", "warn", "limit", "over"];
const CAT_AUDIO = ["katayoun", "eskandar"].flatMap((cat) =>
  CAT_LINES.flatMap((line) => ["", "-2"].map((suffix) => `/assist/${cat}-${line}${suffix}.mp3`)),
);
const ASSETS = ["/assist/cats.webp", ...CAT_AUDIO, "/icon.svg", "/icons/192", "/icons/512", "/icons/maskable", "/icons/maskable-192", "/icons/apple", "/brand/dakhl-logo-ink.svg", "/brand/dakhl-logo-white.svg", "/brand/dakhl-logo-orange.svg", "/brand/icon-192.svg", "/manifest.webmanifest"];

function isAsset(url) {
  return url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/landing/banks/") || ASSETS.includes(url.pathname);
}

async function installShell() {
  const cache = await caches.open(CACHE);
  const assets = new Set(ASSETS);
  await Promise.all(SHELL.map(async (path) => {
    const response = await fetch(path, { cache: "reload", credentials: "omit" });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html")) {
      throw new Error("Offline shell unavailable");
    }
    const html = await response.clone().text();
    for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
      assets.add(match[1].replace(/&amp;/g, "&"));
    }
    await cache.put(path, response);
  }));
  await cache.addAll([...assets].map((path) => new Request(path, { credentials: "omit", cache: "reload" })));
  const fonts = new Set();
  for (const asset of assets) {
    if (!asset.endsWith(".css")) continue;
    const css = await (await cache.match(asset)).text();
    for (const match of css.matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)) {
      const url = new URL(match[1], new URL(asset, self.location.origin));
      if (url.origin === self.location.origin) fonts.add(url.pathname);
    }
  }
  await cache.addAll([...fonts].map((path) => new Request(path, { credentials: "omit" })));
  await self.skipWaiting();
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const previous = keys.filter((key) => key.startsWith("dakhl-shell-") && key !== CACHE).at(-1);
    await Promise.all(keys
      .filter((key) => (/^dakhl-v\d+$/.test(key) || key.startsWith("dakhl-shell-")) && key !== CACHE && key !== previous)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function legacySms(url) {
  return url.searchParams.has("sms") || url.searchParams.has("text") ||
    (["/", "/app", "/app/", "/app/sms-import"].includes(url.pathname) && url.searchParams.has("title"));
}

async function navigate(request, url) {
  const cache = await caches.open(CACHE);
  if (legacySms(url)) {
    const safe = new URL("/app#legacy-sms", url.origin);
    return Response.redirect(safe.href, 303);
  }
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(4000) });
    if (response.ok && response.headers.get("content-type")?.startsWith("text/html")) {
      await cache.put(url.pathname, response.clone()).catch(() => {});
      return response;
    }
    if (response.status < 500) return response;
  } catch {
    // Serve the last complete shell when the network is unavailable.
  }
  const exact = await cache.match(url.pathname);
  if (exact) return exact;
  if (/^\/app\/reports\/[\d-]+\/?$/.test(url.pathname)) {
    const detail = await cache.match("/app/reports/offline-shell");
    if (detail) return detail;
  }
  return (await cache.match("/app")) ?? Response.error();
}

async function staticAsset(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch {
    const keys = await caches.keys();
    for (const key of keys.filter((name) => name.startsWith("dakhl-shell-") && name !== CACHE)) {
      const match = await (await caches.open(key)).match(request);
      if (match) return match;
    }
    return Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === "GET" && request.mode === "navigate" &&
      (url.pathname === "/" || url.pathname === "/app" || url.pathname.startsWith("/app/"))) {
    event.respondWith(navigate(request, url));
  } else if (request.method === "GET" && isAsset(url)) {
    event.respondWith(staticAsset(request));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.url || "/app/reports/savings", self.location.origin);
    if (target.origin !== self.location.origin || !(target.pathname === "/app" || target.pathname.startsWith("/app/"))) return;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).pathname.startsWith("/app"));
    if (existing) {
      await existing.navigate(target.href);
      await existing.focus();
    } else await self.clients.openWindow(target.href);
  })());
});

const PUSH_STATE = "dakhl-push-state";
const PUSH_STATE_URL = new URL("/__push-settings", self.location.origin).href;

self.addEventListener("message", (event) => {
  const source = event.source;
  if (!source || !("url" in source) || new URL(source.url).origin !== self.location.origin) return;
  if (event.data?.type === "PUSH_SETTINGS") {
    event.waitUntil((async () => {
      const cache = await caches.open(PUSH_STATE);
      await cache.put(PUSH_STATE_URL, new Response(JSON.stringify(event.data.config), {
        headers: { "content-type": "application/json" },
      }));
    })());
  } else if (event.data?.type === "CLEAR_PUSH_SETTINGS") {
    event.waitUntil(caches.delete(PUSH_STATE));
  }
});

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data?.json() ?? {}; } catch { /* Display a generic notification for malformed payloads. */ }
    const title = typeof payload?.title === "string" && payload.title ? payload.title.slice(0, 200) : "دخل | Dakhl";
    const body = typeof payload?.body === "string" ? payload.body.slice(0, 500) : "اعلان جدیدی در دخل دارید.";
    let url = "/app";
    try {
      const target = new URL(payload?.url ?? "/app", self.location.origin);
      if (target.origin === self.location.origin && (target.pathname === "/app" || target.pathname.startsWith("/app/"))) url = target.pathname + target.search + target.hash;
    } catch { /* Use the app home for invalid notification destinations. */ }
    await self.registration.showNotification(title, {
      body, icon: "/icons/192", badge: "/icons/192",
      tag: typeof payload?.tag === "string" ? payload.tag.slice(0, 150) : "dakhl-notification",
      data: { url, kind: payload?.kind, id: payload?.id },
    });
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) client.postMessage({ type: "DAKHL_PUSH", kind: payload?.kind });
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const configResponse = await (await caches.open(PUSH_STATE)).match(PUSH_STATE_URL);
    if (!configResponse || !event.oldSubscription) return;
    const config = await configResponse.json();
    const subscription = event.newSubscription ?? await self.registration.pushManager.subscribe(event.oldSubscription.options);
    await fetch("/api/backend/push/subscription", {
      method: "POST", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...config, subscription: subscription.toJSON() }),
    });
  })());
});
