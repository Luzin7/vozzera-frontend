import { deletePushSubscription, getPushConfig, savePushSubscription } from "@/lib/vozzera/api";
import type { PushSubscriptionInput } from "@/lib/vozzera/api";
import { notificationPermissionGranted } from "@/lib/vozzera/notifications";
import { isAppleMobile } from "@/lib/vozzera/pwa";
import {
  resolveServiceWorkerRegistration,
  SW_READY_TIMEOUT_MS,
} from "@/lib/vozzera/service-worker";

export const PUSH_UNSUBSCRIBE_TIMEOUT_MS = SW_READY_TIMEOUT_MS;

export type PushSyncStatus =
  "unsupported" | "denied" | "disabled" | "synced" | "unsubscribed" | "error";

export type UnsubscribePushOptions = {
  notifyBackend?: boolean;
};

let pushSyncEpoch = 0;

function isStandaloneDisplay(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches
  );
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return false;
  }
  if (isAppleMobile(navigator.userAgent, navigator.maxTouchPoints) && !isStandaloneDisplay()) {
    return false;
  }
  return true;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);

  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }

  return output;
}

export function readRoomParamFromSearch(search: string): string | null {
  const room = new URLSearchParams(search).get("room")?.trim();
  return room ? room : null;
}

export function withRoomSearchParam(href: string, roomId: string | null): string {
  const url = new URL(href);
  if (roomId) url.searchParams.set("room", roomId);
  if (!roomId) url.searchParams.delete("room");
  return url.toString();
}

function keysMatch(
  existing: ArrayBuffer | null | undefined,
  expected: Uint8Array<ArrayBuffer>,
): boolean {
  if (!existing) return false;
  const current = new Uint8Array(existing);
  if (current.byteLength !== expected.byteLength) return false;

  for (let i = 0; i < expected.byteLength; i += 1) {
    if (current[i] !== expected[i]) return false;
  }
  return true;
}

function shouldRotateSubscription(
  existing: PushSubscription,
  expectedKey: Uint8Array<ArrayBuffer>,
): boolean {
  const currentKey = existing.options?.applicationServerKey;
  if (currentKey === undefined) return false;
  return !keysMatch(currentKey, expectedKey);
}

function extractSubscriptionKeys(subscription: PushSubscription): PushSubscriptionInput | null {
  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.["p256dh"];
  const auth = json.keys?.["auth"];

  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}

async function ensureSubscription(
  pushManager: PushManager,
  expectedKey: Uint8Array<ArrayBuffer>,
  epoch: number,
): Promise<PushSubscription | null> {
  const existing = await pushManager.getSubscription();
  if (epoch !== pushSyncEpoch) return null;

  if (existing && !shouldRotateSubscription(existing, expectedKey)) {
    return existing;
  }

  if (existing) {
    await deletePushSubscription(existing.endpoint).catch(() => undefined);
    await existing.unsubscribe().catch(() => undefined);
    if (epoch !== pushSyncEpoch) return null;
  }

  const created = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: expectedKey,
  });
  if (epoch !== pushSyncEpoch) {
    void created.unsubscribe().catch(() => null);
    return null;
  }
  return created;
}

async function subscribeCurrentDevice(epoch: number): Promise<PushSyncStatus> {
  const config = await getPushConfig();
  if (epoch !== pushSyncEpoch) return "unsubscribed";
  if (!config.enabled || !config.public_key) return "disabled";

  const registration = await resolveServiceWorkerRegistration();
  if (epoch !== pushSyncEpoch) return "unsubscribed";
  if (!registration?.pushManager) return "unsupported";

  const expectedKey = urlBase64ToUint8Array(config.public_key);
  const subscription = await ensureSubscription(registration.pushManager, expectedKey, epoch);
  if (!subscription || epoch !== pushSyncEpoch) return "unsubscribed";

  const payload = extractSubscriptionKeys(subscription);
  if (!payload) return "error";

  await savePushSubscription(payload);
  return epoch === pushSyncEpoch ? "synced" : "unsubscribed";
}

export async function syncPushSubscription(enabled: boolean): Promise<PushSyncStatus> {
  if (!enabled) return unsubscribePush();
  if (!isPushSupported()) return "unsupported";
  if (!notificationPermissionGranted()) return "denied";

  const epoch = pushSyncEpoch;
  try {
    return await subscribeCurrentDevice(epoch);
  } catch {
    return "error";
  }
}

async function clearPushSubscription(
  notifyBackend: boolean,
  signal: AbortSignal,
): Promise<PushSyncStatus> {
  const registration = await resolveServiceWorkerRegistration(PUSH_UNSUBSCRIBE_TIMEOUT_MS);
  if (!registration?.pushManager) return "unsupported";

  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return "unsubscribed";

  if (notifyBackend) {
    await deletePushSubscription(subscription.endpoint, signal).catch(() => undefined);
  }
  await subscription.unsubscribe().catch(() => undefined);
  return "unsubscribed";
}

export async function unsubscribePush(
  options: UnsubscribePushOptions = {},
): Promise<PushSyncStatus> {
  pushSyncEpoch += 1;
  if (typeof window === "undefined" || typeof navigator === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator)) return "unsupported";

  const notifyBackend = options.notifyBackend ?? true;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<PushSyncStatus>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve("error");
    }, PUSH_UNSUBSCRIBE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([clearPushSubscription(notifyBackend, controller.signal), timeout]);
  } catch {
    return "error";
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
