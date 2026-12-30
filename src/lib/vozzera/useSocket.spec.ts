// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isUnauthorized, probeCurrentUser, setUnauthorizedHandler } from "@/lib/vozzera/api";
import { useSocket } from "@/lib/vozzera/useSocket";

const ROOM_ID = "00000000-0000-4000-8000-000000000001";
const LEAVE = { roomId: ROOM_ID, sid: "PA_local" };

class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static instances: FakeSocket[] = [];

  readyState = FakeSocket.CONNECTING;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;

  constructor() {
    FakeSocket.instances.push(this);
  }

  static opened(): FakeSocket {
    const [socket] = FakeSocket.instances;
    if (!socket) throw new Error("useSocket did not open a socket");
    return socket;
  }

  send(frame: string) {
    this.sent.push(frame);
  }

  close() {
    this.readyState = FakeSocket.CLOSED;
  }
}

function openSocket(socket: FakeSocket) {
  socket.readyState = FakeSocket.OPEN;
  socket.onopen?.();
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeSocket);
});

afterEach(() => {
  cleanup();
  setUnauthorizedHandler(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  FakeSocket.instances.length = 0;
});

describe("useSocket sendVoiceLeave", () => {
  it("sends voice.leave with the room id and participant sid while the socket is open", () => {
    const { result } = renderHook(() => useSocket({ enabled: true, onEvent: vi.fn() }));
    const socket = FakeSocket.opened();
    openSocket(socket);

    result.current.sendVoiceLeave(LEAVE);

    expect(socket.sent.map((frame) => JSON.parse(frame))).toEqual([
      {
        v: 1,
        type: "voice.leave",
        topic: `room:${ROOM_ID}`,
        ts: expect.any(String),
        data: { room_id: ROOM_ID, sid: "PA_local" },
      },
    ]);
  });

  it("drops voice.leave while the socket is closed instead of queueing it", () => {
    const { result } = renderHook(() => useSocket({ enabled: true, onEvent: vi.fn() }));
    const socket = FakeSocket.opened();
    socket.readyState = FakeSocket.CLOSED;

    result.current.sendVoiceLeave(LEAVE);
    openSocket(socket);

    expect(socket.sent).toEqual([]);
  });

  it("does nothing without a socket", () => {
    const { result } = renderHook(() => useSocket({ enabled: false, onEvent: vi.fn() }));

    expect(() => result.current.sendVoiceLeave(LEAVE)).not.toThrow();
    expect(FakeSocket.instances).toEqual([]);
  });
});

describe("useSocket reconnect session check", () => {
  it("notifies session expiry when probeCurrentUser returns 401", async () => {
    vi.useFakeTimers();
    let releaseBody: () => void = () => undefined;
    const response = new Response("Token inválido", { status: 401 });
    response.text = () =>
      new Promise<string>((resolve) => {
        releaseBody = () => resolve("Token inválido");
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response),
    );
    const onSessionExpired = vi.fn();
    const isSessionAlive = async () => {
      try {
        await probeCurrentUser();
        return true;
      } catch (err) {
        return !isUnauthorized(err);
      }
    };

    const { rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useSocket({
          enabled,
          onEvent: vi.fn(),
          onSessionExpired,
          isSessionAlive,
        }),
      { initialProps: { enabled: true } },
    );

    const onUnauthorized = vi.fn(() => rerender({ enabled: false }));
    setUnauthorizedHandler(onUnauthorized);
    const socket = FakeSocket.opened();
    openSocket(socket);
    act(() => socket.onclose?.({ code: 1006 }));

    await act(() => vi.advanceTimersByTimeAsync(1000));
    releaseBody();
    await act(async () => Promise.resolve());

    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it("ignores session check failure after the hook unmounts", async () => {
    vi.useFakeTimers();
    let resolveProbe: (alive: boolean) => void = () => undefined;
    const isSessionAlive = () =>
      new Promise<boolean>((resolve) => {
        resolveProbe = resolve;
      });
    const onSessionExpired = vi.fn();

    const { unmount } = renderHook(() =>
      useSocket({
        enabled: true,
        onEvent: vi.fn(),
        onSessionExpired,
        isSessionAlive,
      }),
    );

    const socket = FakeSocket.opened();
    openSocket(socket);
    act(() => socket.onclose?.({ code: 1006 }));
    await act(() => vi.advanceTimersByTimeAsync(1000));

    unmount();
    await act(async () => resolveProbe(false));

    expect(onSessionExpired).not.toHaveBeenCalled();
  });
});
