import { afterEach, describe, expect, it, vi } from "vitest";

import { deletePushSubscription, getPushConfig, savePushSubscription } from "@/lib/vozzera/api";
import {
  isPushSupported,
  PUSH_UNSUBSCRIBE_TIMEOUT_MS,
  readRoomParamFromSearch,
  syncPushSubscription,
  unsubscribePush,
  urlBase64ToUint8Array,
  withRoomSearchParam,
} from "@/lib/vozzera/push";
import {
  resolveServiceWorkerRegistration,
  SW_READY_TIMEOUT_MS,
} from "@/lib/vozzera/service-worker";

vi.mock("@/lib/vozzera/api", () => ({
  getPushConfig: vi.fn(),
  savePushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}));

const PUBLIC_KEY =
  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
const OTHER_PUBLIC_KEY =
  "BFgK3j8fS0yB6n8k2K0p3R9nM8jL7wX6cV5bN4mK3jH2gF1dS0aP9oI8uY7tR6eW5qA4sD3fG2hJ1kL0zX9cV8b";

function makeSubscription(
  endpoint = "https://push.test/sub-1",
  applicationServerKey: ArrayBuffer | null | undefined = urlBase64ToUint8Array(PUBLIC_KEY).buffer,
) {
  return {
    endpoint,
    options: { applicationServerKey },
    toJSON: () => ({
      endpoint,
      keys: { p256dh: "p256dh-key", auth: "auth-key" },
    }),
    unsubscribe: vi.fn(async () => true),
  };
}

function stubPushEnvironment(
  options: {
    permission?: NotificationPermission;
    userAgent?: string;
    maxTouchPoints?: number;
    standalone?: boolean;
    pushManager?: {
      getSubscription: ReturnType<typeof vi.fn>;
      subscribe: ReturnType<typeof vi.fn>;
    };
    ready?: Promise<unknown>;
    getRegistration?: () => Promise<unknown>;
  } = {},
) {
  const pushManager = options.pushManager ?? {
    getSubscription: vi.fn(async () => null),
    subscribe: vi.fn(async () => makeSubscription()),
  };
  const registration = { pushManager };

  vi.stubGlobal("Notification", { permission: options.permission ?? "granted" });
  vi.stubGlobal("window", {
    PushManager: class {},
    Notification: { permission: options.permission ?? "granted" },
    matchMedia: vi.fn(() => ({ matches: options.standalone ?? false })),
  });
  vi.stubGlobal("navigator", {
    userAgent: options.userAgent ?? "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0",
    maxTouchPoints: options.maxTouchPoints ?? 0,
    standalone: options.standalone ?? false,
    serviceWorker: {
      ready: options.ready ?? Promise.resolve(registration),
      getRegistration: options.getRegistration ?? (async () => registration),
    },
  });

  return { pushManager, registration };
}

describe("push helpers", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("decodes url-safe base64 VAPID keys into Uint8Array", () => {
    const bytes = urlBase64ToUint8Array(PUBLIC_KEY);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(0x04);
  });

  it("reads and updates the room search parameter safely", () => {
    expect(readRoomParamFromSearch("?room=r1")).toBe("r1");
    expect(readRoomParamFromSearch("?foo=bar&room=%20%20")).toBeNull();
    expect(readRoomParamFromSearch("")).toBeNull();

    expect(withRoomSearchParam("https://app.vozzera.test/", "r1")).toBe(
      "https://app.vozzera.test/?room=r1",
    );
    expect(withRoomSearchParam("https://app.vozzera.test/?foo=1&room=r1", "r2")).toBe(
      "https://app.vozzera.test/?foo=1&room=r2",
    );
    expect(withRoomSearchParam("https://app.vozzera.test/?room=r1", null)).toBe(
      "https://app.vozzera.test/",
    );
  });

  it("detects push support and blocks iOS Safari non-standalone cleanly", () => {
    stubPushEnvironment();
    expect(isPushSupported()).toBe(true);

    stubPushEnvironment({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      maxTouchPoints: 5,
      standalone: false,
    });
    expect(isPushSupported()).toBe(false);

    stubPushEnvironment({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      maxTouchPoints: 5,
      standalone: true,
    });
    expect(isPushSupported()).toBe(true);

    vi.stubGlobal("window", {});
    expect(isPushSupported()).toBe(false);
  });

  it("returns explicit statuses for disabled, denied, unsupported, and error", async () => {
    vi.stubGlobal("window", {});
    await expect(syncPushSubscription(true)).resolves.toBe("unsupported");

    stubPushEnvironment({ permission: "default" });
    await expect(syncPushSubscription(true)).resolves.toBe("denied");
    expect(getPushConfig).not.toHaveBeenCalled();

    stubPushEnvironment();
    vi.mocked(getPushConfig).mockResolvedValueOnce({ enabled: false, public_key: "" });
    await expect(syncPushSubscription(true)).resolves.toBe("disabled");

    vi.mocked(getPushConfig).mockRejectedValueOnce(new Error("network down"));
    await expect(syncPushSubscription(true)).resolves.toBe("error");
  });

  it("subscribes with applicationServerKey and saves subscription when none exists", async () => {
    const subscription = makeSubscription("https://push.test/new");
    const { pushManager } = stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => null),
        subscribe: vi.fn(async () => subscription),
      },
    });
    vi.mocked(getPushConfig).mockResolvedValueOnce({ enabled: true, public_key: PUBLIC_KEY });
    vi.mocked(savePushSubscription).mockResolvedValueOnce(undefined);

    await expect(syncPushSubscription(true)).resolves.toBe("synced");

    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array),
    });
    expect(savePushSubscription).toHaveBeenCalledWith({
      endpoint: "https://push.test/new",
      p256dh: "p256dh-key",
      auth: "auth-key",
    });
  });

  it("reuses an existing subscription when its applicationServerKey matches", async () => {
    const existing = makeSubscription("https://push.test/existing");
    const { pushManager } = stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => existing),
        subscribe: vi.fn(),
      },
    });
    vi.mocked(getPushConfig).mockResolvedValueOnce({ enabled: true, public_key: PUBLIC_KEY });
    vi.mocked(savePushSubscription).mockResolvedValueOnce(undefined);

    await expect(syncPushSubscription(true)).resolves.toBe("synced");

    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(savePushSubscription).toHaveBeenCalledWith({
      endpoint: "https://push.test/existing",
      p256dh: "p256dh-key",
      auth: "auth-key",
    });
  });

  it("rotates the subscription when the VAPID applicationServerKey changes", async () => {
    const existing = makeSubscription(
      "https://push.test/old",
      urlBase64ToUint8Array(OTHER_PUBLIC_KEY).buffer,
    );
    const created = makeSubscription("https://push.test/rotated");
    const { pushManager } = stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => existing),
        subscribe: vi.fn(async () => created),
      },
    });
    vi.mocked(getPushConfig).mockResolvedValueOnce({ enabled: true, public_key: PUBLIC_KEY });
    vi.mocked(deletePushSubscription).mockResolvedValueOnce(undefined);
    vi.mocked(savePushSubscription).mockResolvedValueOnce(undefined);

    await expect(syncPushSubscription(true)).resolves.toBe("synced");

    expect(deletePushSubscription).toHaveBeenCalledWith("https://push.test/old");
    expect(existing.unsubscribe).toHaveBeenCalledTimes(1);
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(savePushSubscription).toHaveBeenCalledWith({
      endpoint: "https://push.test/rotated",
      p256dh: "p256dh-key",
      auth: "auth-key",
    });
  });

  it("aborts a stale syncPushSubscription when unsubscribePush runs concurrently", async () => {
    let resolveConfig: (value: { enabled: boolean; public_key: string }) => void = () => undefined;
    const { pushManager } = stubPushEnvironment();
    vi.mocked(getPushConfig).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveConfig = resolve;
        }),
    );

    const syncing = syncPushSubscription(true);
    await unsubscribePush({ notifyBackend: false });
    resolveConfig({ enabled: true, public_key: PUBLIC_KEY });

    await expect(syncing).resolves.toBe("unsubscribed");
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(savePushSubscription).not.toHaveBeenCalled();
  });

  it("unsubscribes an orphaned subscription created after logout bumped the epoch", async () => {
    let resolveSubscribe: (value: ReturnType<typeof makeSubscription>) => void = () => undefined;
    const orphan = makeSubscription("https://push.test/orphan");
    const { pushManager } = stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => null),
        subscribe: vi.fn(
          () =>
            new Promise<ReturnType<typeof makeSubscription>>((resolve) => {
              resolveSubscribe = resolve;
            }),
        ),
      },
    });
    vi.mocked(getPushConfig).mockResolvedValueOnce({ enabled: true, public_key: PUBLIC_KEY });

    const syncing = syncPushSubscription(true);
    await vi.waitFor(() => expect(pushManager.subscribe).toHaveBeenCalledTimes(1));
    await unsubscribePush({ notifyBackend: false });
    resolveSubscribe(orphan);

    await expect(syncing).resolves.toBe("unsubscribed");
    expect(orphan.unsubscribe).toHaveBeenCalledTimes(1);
    expect(savePushSubscription).not.toHaveBeenCalled();
  });

  it("deletes backend subscription before unsubscribing locally", async () => {
    const order: string[] = [];
    const subscription = {
      ...makeSubscription("https://push.test/sub-1"),
      unsubscribe: vi.fn(async () => {
        order.push("unsubscribe");
        return true;
      }),
    };
    stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => subscription),
        subscribe: vi.fn(),
      },
    });
    vi.mocked(deletePushSubscription).mockImplementationOnce(async () => {
      order.push("delete");
    });

    await expect(unsubscribePush()).resolves.toBe("unsubscribed");

    expect(order).toEqual(["delete", "unsubscribe"]);
    expect(deletePushSubscription).toHaveBeenCalledWith(
      "https://push.test/sub-1",
      expect.any(AbortSignal),
    );
  });

  it("can unsubscribe locally without calling the backend", async () => {
    const subscription = makeSubscription("https://push.test/local-only");
    stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => subscription),
        subscribe: vi.fn(),
      },
    });

    await expect(unsubscribePush({ notifyBackend: false })).resolves.toBe("unsubscribed");

    expect(deletePushSubscription).not.toHaveBeenCalled();
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("unsubscribes when syncPushSubscription(false) is called", async () => {
    const subscription = makeSubscription("https://push.test/sub-off");
    stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => subscription),
        subscribe: vi.fn(),
      },
    });
    vi.mocked(deletePushSubscription).mockResolvedValueOnce(undefined);

    await expect(syncPushSubscription(false)).resolves.toBe("unsubscribed");

    expect(deletePushSubscription).toHaveBeenCalledTimes(1);
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("times out cleanly when unsubscribe backend or serviceWorker.ready hangs", async () => {
    vi.useFakeTimers();
    const subscription = makeSubscription("https://push.test/slow");
    stubPushEnvironment({
      pushManager: {
        getSubscription: vi.fn(async () => subscription),
        subscribe: vi.fn(),
      },
    });
    vi.mocked(deletePushSubscription).mockImplementationOnce(
      () => new Promise<void>(() => undefined),
    );

    const pendingDelete = unsubscribePush();
    await vi.advanceTimersByTimeAsync(PUSH_UNSUBSCRIBE_TIMEOUT_MS);
    await expect(pendingDelete).resolves.toBe("error");

    stubPushEnvironment({ ready: new Promise(() => undefined) });
    const pendingSw = resolveServiceWorkerRegistration(SW_READY_TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(SW_READY_TIMEOUT_MS);
    await expect(pendingSw).resolves.toBeNull();
  });
});
