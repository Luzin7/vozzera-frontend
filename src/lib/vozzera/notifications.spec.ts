import { afterEach, describe, expect, it, vi } from "vitest";

import {
  canNotify,
  initialNotificationsEnabled,
  NOTIFICATIONS_NUDGE_STORAGE_KEY,
  playMessageSound,
  NOTIFICATIONS_STORAGE_KEY,
  readNotificationsEnabled,
  readNotificationsNudgeAsked,
  readSoundEnabled,
  shouldShowNotificationsNudge,
  showLocalNotification,
  SOUND_STORAGE_KEY,
  writeNotificationsEnabled,
  writeNotificationsNudgeAsked,
  writeSoundEnabled,
} from "./notifications";
import type { NotificationStorage } from "./notifications";

function memoryStorage(): NotificationStorage {
  const values = new Map<string, string>();

  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe("readNotificationsEnabled", () => {
  it("returns null when nothing is stored", () => {
    expect(readNotificationsEnabled(memoryStorage())).toBeNull();
  });

  it("returns true when stored as 1", () => {
    const storage = memoryStorage();
    storage.setItem(NOTIFICATIONS_STORAGE_KEY, "1");

    expect(readNotificationsEnabled(storage)).toBe(true);
  });

  it("returns false when stored as 0", () => {
    const storage = memoryStorage();
    storage.setItem(NOTIFICATIONS_STORAGE_KEY, "0");

    expect(readNotificationsEnabled(storage)).toBe(false);
  });

  it("returns null when storage is unavailable", () => {
    expect(readNotificationsEnabled(null)).toBeNull();
  });
});

describe("writeNotificationsEnabled", () => {
  it("stores 1 when enabled", () => {
    const storage = memoryStorage();
    writeNotificationsEnabled(storage, true);

    expect(storage.getItem(NOTIFICATIONS_STORAGE_KEY)).toBe("1");
  });

  it("removes the key when disabled", () => {
    const storage = memoryStorage();
    storage.setItem(NOTIFICATIONS_STORAGE_KEY, "1");
    writeNotificationsEnabled(storage, false);

    expect(storage.getItem(NOTIFICATIONS_STORAGE_KEY)).toBeNull();
  });

  it("does nothing when storage is unavailable", () => {
    expect(() => writeNotificationsEnabled(null, true)).not.toThrow();
  });
});

describe("initialNotificationsEnabled", () => {
  it("prefers the stored preference over the browser permission", () => {
    const storage = memoryStorage();
    storage.setItem(NOTIFICATIONS_STORAGE_KEY, "0");

    expect(initialNotificationsEnabled(storage)).toBe(false);
  });

  it("falls back to the browser permission when nothing is stored", () => {
    expect(initialNotificationsEnabled(memoryStorage())).toBe(false);
  });
});

describe("canNotify", () => {
  it("requires the app preference and a hidden tab", () => {
    expect(canNotify(true, true)).toBe(false);
    expect(canNotify(false, true)).toBe(false);
    expect(canNotify(true, false)).toBe(false);
  });
});

describe("readSoundEnabled", () => {
  it("returns true when stored as 1", () => {
    const storage = memoryStorage();
    storage.setItem(SOUND_STORAGE_KEY, "1");

    expect(readSoundEnabled(storage)).toBe(true);
  });

  it("returns false when nothing is stored", () => {
    expect(readSoundEnabled(memoryStorage())).toBe(false);
  });

  it("returns false when storage is unavailable", () => {
    expect(readSoundEnabled(null)).toBe(false);
  });
});

describe("writeSoundEnabled", () => {
  it("stores 1 when enabled", () => {
    const storage = memoryStorage();
    writeSoundEnabled(storage, true);

    expect(storage.getItem(SOUND_STORAGE_KEY)).toBe("1");
  });

  it("removes the key when disabled", () => {
    const storage = memoryStorage();
    storage.setItem(SOUND_STORAGE_KEY, "1");
    writeSoundEnabled(storage, false);

    expect(storage.getItem(SOUND_STORAGE_KEY)).toBeNull();
  });

  it("does nothing when storage is unavailable", () => {
    expect(() => writeSoundEnabled(null, true)).not.toThrow();
  });
});

describe("notifications nudge", () => {
  const base = {
    clientReady: true,
    authenticated: true,
    changelogSettled: true,
    changelogOpen: false,
    notificationsEnabled: false,
    asked: false,
    permission: "default" as const,
  };

  it("shows once for an authenticated user with a fresh permission", () => {
    expect(shouldShowNotificationsNudge(base)).toBe(true);
  });

  it("waits until the changelog query settles", () => {
    expect(shouldShowNotificationsNudge({ ...base, changelogSettled: false })).toBe(false);
  });

  it("stays hidden when the nudge was already asked", () => {
    const storage = memoryStorage();
    writeNotificationsNudgeAsked(storage, true);

    expect(readNotificationsNudgeAsked(storage)).toBe(true);
    expect(shouldShowNotificationsNudge({ ...base, asked: true })).toBe(false);
  });

  it("waits while the changelog dialog is open", () => {
    expect(shouldShowNotificationsNudge({ ...base, changelogOpen: true })).toBe(false);
  });

  it("stays hidden when notifications are already enabled or permission is decided", () => {
    expect(shouldShowNotificationsNudge({ ...base, notificationsEnabled: true })).toBe(false);
    expect(shouldShowNotificationsNudge({ ...base, permission: "granted" })).toBe(false);
    expect(shouldShowNotificationsNudge({ ...base, permission: "denied" })).toBe(false);
    expect(shouldShowNotificationsNudge({ ...base, permission: "unsupported" })).toBe(false);
  });

  it("stays hidden before the client is ready or before authentication", () => {
    expect(shouldShowNotificationsNudge({ ...base, clientReady: false })).toBe(false);
    expect(shouldShowNotificationsNudge({ ...base, authenticated: false })).toBe(false);
  });

  it("persists the asked choice", () => {
    const storage = memoryStorage();
    writeNotificationsNudgeAsked(storage, true);
    expect(storage.getItem(NOTIFICATIONS_NUDGE_STORAGE_KEY)).toBe("1");

    writeNotificationsNudgeAsked(storage, false);
    expect(storage.getItem(NOTIFICATIONS_NUDGE_STORAGE_KEY)).toBeNull();
  });
});

describe("playMessageSound", () => {
  class FakeAudioContext {
    static instances: FakeAudioContext[] = [];
    currentTime = 0;
    destination = {};
    resumed = false;

    constructor() {
      FakeAudioContext.instances.push(this);
    }

    resume() {
      this.resumed = true;
      return Promise.resolve();
    }

    createOscillator() {
      return {
        type: "",
        frequency: { setValueAtTime: () => undefined },
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    }

    createGain() {
      return {
        gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined },
        connect: () => undefined,
      };
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reuses one audio context and resumes it for every sound", () => {
    vi.stubGlobal("window", { AudioContext: FakeAudioContext });

    playMessageSound();
    playMessageSound();

    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0]?.resumed).toBe(true);
  });
});

describe("showLocalNotification", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prefers service worker registration.showNotification when available", async () => {
    const showNotification = vi.fn(async () => undefined);
    const NotificationMock = vi.fn();
    vi.stubGlobal("Notification", NotificationMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: vi.fn(async () => ({ showNotification })),
        ready: Promise.resolve({ showNotification }),
      },
    });

    await showLocalNotification("# geral", {
      body: "oi",
      tag: "room:r1",
      data: { roomId: "r1", url: "/?room=r1" },
      onClick: () => undefined,
    });

    expect(showNotification).toHaveBeenCalledWith("# geral", {
      body: "oi",
      tag: "room:r1",
      data: { roomId: "r1", url: "/?room=r1" },
    });
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it("falls back to new Notification when no service worker is registered", async () => {
    const close = vi.fn();
    const onClick = vi.fn();
    const instance = { close, onclick: null as (() => void) | null };
    const NotificationMock = vi.fn(function () {
      return instance;
    });
    vi.stubGlobal("Notification", NotificationMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: vi.fn(async () => undefined),
        ready: new Promise(() => undefined),
      },
    });

    await showLocalNotification("Chamada de voz", { body: "aviso", onClick });

    expect(NotificationMock).toHaveBeenCalledWith("Chamada de voz", { body: "aviso" });
    instance.onclick?.();
    expect(close).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("falls back safely when registration.showNotification rejects", async () => {
    const showNotification = vi.fn(async () => {
      throw new Error("blocked");
    });
    const NotificationMock = vi.fn();
    vi.stubGlobal("Notification", NotificationMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: vi.fn(async () => ({ showNotification })),
        ready: Promise.resolve({ showNotification }),
      },
    });

    await expect(showLocalNotification("Vozzera", { body: "teste" })).resolves.toBeUndefined();
    expect(NotificationMock).toHaveBeenCalledWith("Vozzera", { body: "teste" });
  });

  it("swallows errors when new Notification throws Illegal constructor", async () => {
    vi.stubGlobal(
      "Notification",
      vi.fn(function () {
        throw new TypeError("Illegal constructor");
      }),
    );
    vi.stubGlobal("navigator", {});

    await expect(showLocalNotification("Vozzera", { body: "teste" })).resolves.toBeUndefined();
  });

  it("falls back to new Notification when serviceWorker.ready hangs past timeout", async () => {
    vi.useFakeTimers();
    const NotificationMock = vi.fn();
    vi.stubGlobal("Notification", NotificationMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistration: vi.fn(async () => ({})),
        ready: new Promise(() => undefined),
      },
    });

    const pending = showLocalNotification("Vozzera", { body: "timeout" });
    await vi.advanceTimersByTimeAsync(3000);
    await pending;

    expect(NotificationMock).toHaveBeenCalledWith("Vozzera", { body: "timeout" });
    vi.useRealTimers();
  });
});
