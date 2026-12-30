import { resolveServiceWorkerRegistration } from "@/lib/vozzera/service-worker";

export const NOTIFICATIONS_STORAGE_KEY = "vozzera:notifications-enabled";
export const SOUND_STORAGE_KEY = "vozzera:sound-enabled";
export const NOTIFICATIONS_NUDGE_STORAGE_KEY = "vozzera:notifications-nudge-asked";

export type NotificationStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readNotificationsEnabled(storage: NotificationStorage | null): boolean | null {
  if (storage === null) return null;

  const value = storage.getItem(NOTIFICATIONS_STORAGE_KEY);
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

export function writeNotificationsEnabled(
  storage: NotificationStorage | null,
  enabled: boolean,
): void {
  if (storage === null) return;

  if (enabled) storage.setItem(NOTIFICATIONS_STORAGE_KEY, "1");
  else storage.removeItem(NOTIFICATIONS_STORAGE_KEY);
}

export function readSoundEnabled(storage: NotificationStorage | null): boolean {
  if (storage === null) return false;
  return storage.getItem(SOUND_STORAGE_KEY) === "1";
}

export function writeSoundEnabled(storage: NotificationStorage | null, enabled: boolean): void {
  if (storage === null) return;
  if (enabled) storage.setItem(SOUND_STORAGE_KEY, "1");
  else storage.removeItem(SOUND_STORAGE_KEY);
}

export function notificationPermissionGranted(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "granted";
}

export type NotificationPermissionState = NotificationPermission | "unsupported";

export function notificationPermissionState(): NotificationPermissionState {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export type NotificationsNudgeInput = {
  clientReady: boolean;
  authenticated: boolean;
  changelogSettled: boolean;
  changelogOpen: boolean;
  notificationsEnabled: boolean;
  asked: boolean;
  permission: NotificationPermissionState;
};

export function shouldShowNotificationsNudge({
  clientReady,
  authenticated,
  changelogSettled,
  changelogOpen,
  notificationsEnabled,
  asked,
  permission,
}: NotificationsNudgeInput): boolean {
  if (!clientReady || !authenticated || !changelogSettled) return false;
  if (changelogOpen || notificationsEnabled || asked) return false;
  return permission === "default";
}

export function readNotificationsNudgeAsked(storage: NotificationStorage | null): boolean {
  if (storage === null) return false;
  return storage.getItem(NOTIFICATIONS_NUDGE_STORAGE_KEY) === "1";
}

export function writeNotificationsNudgeAsked(
  storage: NotificationStorage | null,
  asked: boolean,
): void {
  if (storage === null) return;
  if (asked) storage.setItem(NOTIFICATIONS_NUDGE_STORAGE_KEY, "1");
  else storage.removeItem(NOTIFICATIONS_NUDGE_STORAGE_KEY);
}

export function initialNotificationsEnabled(storage: NotificationStorage | null): boolean {
  return readNotificationsEnabled(storage) ?? notificationPermissionGranted();
}

export function canNotify(enabled: boolean, hidden: boolean): boolean {
  return enabled && hidden && notificationPermissionGranted();
}

export type LocalNotificationOptions = NotificationOptions & {
  onClick?: () => void;
};

async function showViaServiceWorker(title: string, options: NotificationOptions): Promise<boolean> {
  const registration = await resolveServiceWorkerRegistration();
  if (typeof registration?.showNotification !== "function") return false;

  try {
    await registration.showNotification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function showLocalNotification(
  title: string,
  options: LocalNotificationOptions = {},
): Promise<void> {
  const { onClick, ...notificationOptions } = options;
  if (await showViaServiceWorker(title, notificationOptions)) return;
  if (typeof Notification === "undefined") return;

  try {
    const notification = new Notification(title, notificationOptions);
    if (onClick === undefined) return;
    notification.onclick = () => {
      notification.close();
      onClick();
    };
  } catch {
    // alguns navegadores móveis lançam Illegal constructor para new Notification
  }
}

let messageSoundContext: AudioContext | null = null;

function messageSoundContextFor(): AudioContext {
  messageSoundContext ??= new (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  )();
  return messageSoundContext;
}

export function playMessageSound(): void {
  try {
    const audioCtx = messageSoundContextFor();
    void audioCtx.resume().catch(() => null);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, audioCtx.currentTime);
    osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.25);
  } catch {
    // WebAudio pode falhar em ambientes sem suporte
  }
}
