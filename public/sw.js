const CACHE_NAME = "vozzera-shell-v2";
const SHELL_URL = "/";
const MAX_CACHED_ASSETS = 200;
const NAVIGATION_TIMEOUT_MS = 4000;
const DEFAULT_PUSH_TITLE = "Vozzera";
const DEFAULT_PUSH_BODY = "Nova atividade";
const DEFAULT_PUSH_TAG = "vozzera-notification";
const PUSH_ICON = "/icons/icon-192.png";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(removeOldCaches().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request, url));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirstAsset(request));
  }
});

self.addEventListener("push", (event) => {
  event.waitUntil(handlePush(event));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(handleNotificationClick(event.notification.data));
});

function toSafeRelativeUrl(rawUrl, roomId) {
  if (
    typeof rawUrl === "string" &&
    rawUrl.startsWith("/") &&
    !rawUrl.startsWith("//") &&
    !rawUrl.includes("\\")
  ) {
    return rawUrl;
  }
  if (typeof roomId === "string" && roomId.length > 0) {
    return `/?room=${encodeURIComponent(roomId)}`;
  }
  return SHELL_URL;
}

function parseJsonSafely(data) {
  if (!data || typeof data.json !== "function") return null;
  try {
    const parsed = data.json();
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function parsePushPayload(data) {
  const parsed = parseJsonSafely(data);
  if (!parsed) {
    return {
      title: DEFAULT_PUSH_TITLE,
      body: DEFAULT_PUSH_BODY,
      roomId: "",
      tag: DEFAULT_PUSH_TAG,
      url: SHELL_URL,
    };
  }

  const roomId = typeof parsed.room_id === "string" ? parsed.room_id : "";
  const title =
    typeof parsed.title === "string" && parsed.title.trim().length > 0
      ? parsed.title
      : DEFAULT_PUSH_TITLE;
  const body = typeof parsed.body === "string" ? parsed.body : DEFAULT_PUSH_BODY;
  const tag =
    typeof parsed.tag === "string" && parsed.tag.length > 0
      ? parsed.tag
      : roomId
        ? `room:${roomId}`
        : DEFAULT_PUSH_TAG;

  return { title, body, roomId, tag, url: toSafeRelativeUrl(parsed.url, roomId) };
}

function isSameOriginUrl(rawUrl) {
  try {
    return new URL(rawUrl).origin === self.location.origin;
  } catch {
    return false;
  }
}

function clientMatchesVisibleRoom(client, roomId) {
  if (!roomId || !client.focused || client.visibilityState !== "visible") return false;
  try {
    const url = new URL(client.url);
    return url.origin === self.location.origin && url.searchParams.get("room") === roomId;
  } catch {
    return false;
  }
}

async function handlePush(event) {
  const payload = parsePushPayload(event.data);
  const windowClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (windowClients.some((client) => clientMatchesVisibleRoom(client, payload.roomId))) return;

  await self.registration.showNotification(payload.title, {
    body: payload.body,
    tag: payload.tag,
    renotify: true,
    icon: PUSH_ICON,
    data: { url: payload.url, roomId: payload.roomId },
  });
}

async function handleNotificationClick(rawData) {
  const data = rawData && typeof rawData === "object" ? rawData : {};
  const roomId = typeof data.roomId === "string" ? data.roomId : "";
  const targetUrl = toSafeRelativeUrl(data.url, roomId);
  const windowClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const sameOriginClients = windowClients.filter((client) => isSameOriginUrl(client.url));
  const client = sameOriginClients.find((item) => item.focused) ?? sameOriginClients[0];

  if (client) {
    if (typeof client.focus === "function") {
      try {
        await client.focus();
      } catch {
        // segue para enviar OPEN_ROOM mesmo se focus() falhar
      }
    }
    if (roomId) client.postMessage({ type: "OPEN_ROOM", roomId });
    return;
  }

  await self.clients.openWindow(targetUrl);
}

async function removeOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)));
}

function isShellRequest(url) {
  return url.pathname === SHELL_URL && url.search === "";
}

async function networkFirstNavigation(request, url) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(NAVIGATION_TIMEOUT_MS) });
    if (response.ok && isShellRequest(url)) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(SHELL_URL, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await caches.match(SHELL_URL);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (!response.ok) return response;

  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response.clone());
  await trimAssets(cache);
  return response;
}

async function trimAssets(cache) {
  const keys = await cache.keys();
  const assets = keys.filter((key) => new URL(key.url).pathname.startsWith("/assets/"));
  const excess = assets.length - MAX_CACHED_ASSETS;
  await Promise.all(assets.slice(0, Math.max(excess, 0)).map((key) => cache.delete(key)));
}
