import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

type SwEvent = {
  data?: { json: () => unknown; text?: () => string } | null;
  notification?: { close: () => void; data?: Record<string, unknown> };
  waitUntil: (promise: Promise<unknown>) => void;
};

type FakeClient = {
  url: string;
  focused?: boolean;
  visibilityState?: string;
  focus: ReturnType<typeof vi.fn>;
  postMessage: ReturnType<typeof vi.fn>;
};

function loadServiceWorker(options: { clients?: FakeClient[]; origin?: string } = {}) {
  const origin = options.origin ?? "https://app.vozzera.test";
  const listeners = new Map<string, (event: SwEvent) => void>();
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => undefined);
  const matchAll = vi.fn(async () => options.clients ?? []);
  const cacheKeys = vi.fn(async () => ["vozzera-shell-v1", "vozzera-shell-v2"]);
  const cacheDelete = vi.fn(async () => true);

  const selfMock = {
    location: { origin },
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn(async () => undefined),
      matchAll,
      openWindow,
    },
    registration: { showNotification },
    addEventListener: (type: string, handler: (event: SwEvent) => void) => {
      listeners.set(type, handler);
    },
  };

  const context = vm.createContext({
    self: selfMock,
    URL,
    AbortSignal,
    caches: {
      keys: cacheKeys,
      delete: cacheDelete,
      open: vi.fn(),
      match: vi.fn(),
    },
    fetch: vi.fn(),
  });

  const source = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
  vm.runInContext(source, context, { filename: "public/sw.js" });

  const dispatch = async (type: string, event: Omit<SwEvent, "waitUntil">) => {
    const handler = listeners.get(type);
    if (!handler) throw new Error(`Missing service worker listener for ${type}`);
    const waited: Promise<unknown>[] = [];
    handler({ ...event, waitUntil: (promise) => void waited.push(promise) });
    await Promise.all(waited);
  };

  return { dispatch, showNotification, openWindow, matchAll, cacheDelete, cacheKeys };
}

function makeClient(overrides: Partial<FakeClient> = {}): FakeClient {
  return {
    url: "https://app.vozzera.test/?room=r1",
    focused: false,
    visibilityState: "hidden",
    focus: vi.fn(async () => undefined),
    postMessage: vi.fn(),
    ...overrides,
  };
}

describe("public/sw.js", () => {
  it("bumps CACHE_NAME to vozzera-shell-v2 and deletes old caches on activate", async () => {
    const sw = loadServiceWorker();
    await sw.dispatch("activate", {});

    expect(sw.cacheDelete).toHaveBeenCalledWith("vozzera-shell-v1");
    expect(sw.cacheDelete).not.toHaveBeenCalledWith("vozzera-shell-v2");
  });

  it("shows a notification for a valid push payload", async () => {
    const sw = loadServiceWorker({ clients: [] });
    await sw.dispatch("push", {
      data: {
        json: () => ({
          title: "# geral",
          body: "ana: oi",
          room_id: "r1",
          tag: "room:r1",
          url: "/?room=r1",
          kind: "chat",
        }),
      },
    });

    expect(sw.showNotification).toHaveBeenCalledWith("# geral", {
      body: "ana: oi",
      tag: "room:r1",
      renotify: true,
      icon: "/icons/icon-192.png",
      data: { url: "/?room=r1", roomId: "r1" },
    });
  });

  it("suppresses duplicate push notification when focused visible client is in the same room", async () => {
    const sw = loadServiceWorker({
      clients: [
        makeClient({
          url: "https://app.vozzera.test/?room=r1",
          focused: true,
          visibilityState: "visible",
        }),
      ],
    });

    await sw.dispatch("push", {
      data: {
        json: () => ({
          title: "# geral",
          body: "ana: oi",
          room_id: "r1",
          tag: "room:r1",
          url: "/?room=r1",
          kind: "chat",
        }),
      },
    });

    expect(sw.matchAll).toHaveBeenCalledWith({ type: "window", includeUncontrolled: true });
    expect(sw.showNotification).not.toHaveBeenCalled();
  });

  it("shows notification when client is focused on a different room or not focused", async () => {
    const sw = loadServiceWorker({
      clients: [
        makeClient({
          url: "https://app.vozzera.test/?room=r2",
          focused: true,
          visibilityState: "visible",
        }),
        makeClient({
          url: "https://app.vozzera.test/?room=r1",
          focused: false,
          visibilityState: "visible",
        }),
      ],
    });

    await sw.dispatch("push", {
      data: {
        json: () => ({
          title: "# geral",
          body: "ana: oi",
          room_id: "r1",
          tag: "room:r1",
          url: "/?room=r1",
          kind: "chat",
        }),
      },
    });

    expect(sw.showNotification).toHaveBeenCalledTimes(1);
  });

  it("falls back safely when push payload is malformed or empty", async () => {
    const sw = loadServiceWorker({ clients: [] });
    await sw.dispatch("push", {
      data: {
        json: () => {
          throw new SyntaxError("invalid json");
        },
      },
    });

    expect(sw.showNotification).toHaveBeenCalledWith(
      "Vozzera",
      expect.objectContaining({
        body: expect.any(String),
        icon: "/icons/icon-192.png",
        renotify: true,
        data: { url: "/", roomId: "" },
      }),
    );

    await sw.dispatch("push", { data: null });
    expect(sw.showNotification).toHaveBeenCalledTimes(2);
  });

  it("focuses same-origin client and posts OPEN_ROOM on notificationclick", async () => {
    const foreign = makeClient({ url: "https://other.test/?room=r1" });
    const appClient = makeClient({ url: "https://app.vozzera.test/?room=r2" });
    const close = vi.fn();
    const sw = loadServiceWorker({ clients: [foreign, appClient] });

    await sw.dispatch("notificationclick", {
      notification: { close, data: { roomId: "r1", url: "/?room=r1" } },
    });

    expect(close).toHaveBeenCalledTimes(1);
    expect(foreign.focus).not.toHaveBeenCalled();
    expect(appClient.focus).toHaveBeenCalledTimes(1);
    expect(appClient.postMessage).toHaveBeenCalledWith({ type: "OPEN_ROOM", roomId: "r1" });
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it("opens safe relative URL when no same-origin client exists", async () => {
    const close = vi.fn();
    const sw = loadServiceWorker({ clients: [] });

    await sw.dispatch("notificationclick", {
      notification: { close, data: { roomId: "r1", url: "/?room=r1" } },
    });

    expect(close).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).toHaveBeenCalledWith("/?room=r1");
  });

  it("skips OPEN_ROOM when roomId is empty and still posts when client.focus fails", async () => {
    const focusRejected = makeClient({
      url: "https://app.vozzera.test/?room=r2",
      focus: vi.fn(async () => {
        throw new Error("focus denied");
      }),
    });
    const swWithRoom = loadServiceWorker({ clients: [focusRejected] });
    await swWithRoom.dispatch("notificationclick", {
      notification: { close: vi.fn(), data: { roomId: "r1", url: "/?room=r1" } },
    });
    expect(focusRejected.postMessage).toHaveBeenCalledWith({ type: "OPEN_ROOM", roomId: "r1" });

    const clientNoRoom = makeClient({ url: "https://app.vozzera.test/" });
    const swNoRoom = loadServiceWorker({ clients: [clientNoRoom] });
    await swNoRoom.dispatch("notificationclick", {
      notification: { close: vi.fn(), data: { roomId: "", url: "/" } },
    });
    expect(clientNoRoom.focus).toHaveBeenCalledTimes(1);
    expect(clientNoRoom.postMessage).not.toHaveBeenCalled();
  });

  it("blocks open-redirect URLs on notificationclick", async () => {
    const sw = loadServiceWorker({ clients: [] });

    for (const unsafeUrl of [
      "https://evil.test/phish",
      "//evil.test/phish",
      "/\\evil.test/phish",
      "javascript:alert(1)",
    ]) {
      await sw.dispatch("notificationclick", {
        notification: { close: vi.fn(), data: { roomId: "", url: unsafeUrl } },
      });
    }

    expect(sw.openWindow).toHaveBeenNthCalledWith(1, "/");
    expect(sw.openWindow).toHaveBeenNthCalledWith(2, "/");
    expect(sw.openWindow).toHaveBeenNthCalledWith(3, "/");
    expect(sw.openWindow).toHaveBeenNthCalledWith(4, "/");
  });
});
