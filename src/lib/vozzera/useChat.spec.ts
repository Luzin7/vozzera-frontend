// @vitest-environment jsdom
import { CancelledError, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addReaction,
  ApiError,
  createOrGetDM,
  getCurrentUser,
  getPresence,
  getUserProfile,
  listDMMessages,
  listDMs,
  listMessages,
  listRooms,
  logout as logoutApi,
  removeReaction,
} from "@/lib/vozzera/api";
import { dmKeyFor } from "@/lib/vozzera/dm";
import { isPushSupported, syncPushSubscription, unsubscribePush } from "@/lib/vozzera/push";
import { showLocalNotification } from "@/lib/vozzera/notifications";
import type { MessagesPage } from "@/lib/vozzera/api";
import type { UserProfile } from "@/lib/vozzera/profile";
import type {
  CurrentUser,
  HistoryMessage,
  OutboundEvent,
  PresenceSnapshot,
  Room,
} from "@/lib/vozzera/types";
import { useChat } from "@/lib/vozzera/useChat";
import type { SocketStatus } from "@/lib/vozzera/useSocket";

const ROOM_ID = "00000000-0000-4000-8000-000000000001";
const CAROL_ID = "00000000-0000-4000-8000-0000000000c1";
const LUAN_ID = "00000000-0000-4000-8000-0000000000d1";
const BIA_ID = "00000000-0000-4000-8000-0000000000b1";

const socket = vi.hoisted(() => ({
  status: "connecting" as SocketStatus,
  receive: (_event: OutboundEvent): void => undefined,
  expire: (): void => undefined,
  actions: {
    subscribeRoom: vi.fn(),
    unsubscribeRoom: vi.fn(),
    resubscribeRoom: vi.fn(),
    sendMessage: vi.fn(),
    sendDMMessage: vi.fn(),
    sendTyping: vi.fn(),
    sendDMTyping: vi.fn(),
    sendVoiceLeave: vi.fn(),
    setAwayIntent: vi.fn(),
    dropAwayIntent: vi.fn(),
    resendAwayIntent: vi.fn(),
  },
}));

vi.mock("@/lib/vozzera/useSocket", () => ({
  useSocket: (options: {
    onEvent: (event: OutboundEvent) => void;
    onSessionExpired: () => void;
  }) => {
    socket.receive = options.onEvent;
    socket.expire = options.onSessionExpired;
    return { status: socket.status, ...socket.actions };
  },
}));

const realApi = vi.hoisted(() => ({
  getPresence: null as null | typeof getPresence,
}));

vi.mock("@/lib/vozzera/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/vozzera/api")>();
  realApi.getPresence = actual.getPresence;
  return {
    ...actual,
    listRooms: vi.fn(),
    listDMs: vi.fn(),
    listDMMessages: vi.fn(),
    createOrGetDM: vi.fn(),
    getCurrentUser: vi.fn(),
    getPresence: vi.fn(),
    getUserProfile: vi.fn(),
    listMessages: vi.fn(),
    logout: vi.fn(),
    addReaction: vi.fn(),
    removeReaction: vi.fn(),
  };
});

vi.mock("@/lib/vozzera/push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/vozzera/push")>();
  return {
    ...actual,
    isPushSupported: vi.fn(() => true),
    syncPushSubscription: vi.fn(async () => "synced"),
    unsubscribePush: vi.fn(async () => "unsubscribed"),
  };
});

vi.mock("@/lib/vozzera/notifications", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/vozzera/notifications")>();
  return {
    ...actual,
    showLocalNotification: vi.fn(async () => undefined),
  };
});

const makeRoom = (overrides: Partial<Room> = {}): Room => ({
  id: ROOM_ID,
  name: "geral",
  created_by: null,
  has_voice: false,
  staff_only: false,
  created_at: "2026-08-13T00:00:00Z",
  ...overrides,
});

const makeCurrentUser = (overrides: Partial<CurrentUser> = {}): CurrentUser => ({
  id: LUAN_ID,
  username: "luan",
  role: "user",
  email: "luan@exemplo.test",
  ...overrides,
});

const makePresence = (carol: { display_name?: string; status_text?: string } = {}) =>
  ({
    online: 2,
    offline: 0,
    total: 2,
    online_users: [
      { user_id: LUAN_ID, username: "luan" },
      { user_id: CAROL_ID, username: "carol", display_name: "Carol", ...carol },
    ],
  }) satisfies PresenceSnapshot;

const makeHistoryMessage = (overrides: Partial<HistoryMessage> = {}): HistoryMessage => ({
  id: "m1",
  content: "oi",
  created_at: "2026-08-13T00:00:00Z",
  user_id: CAROL_ID,
  username: "carol",
  display_name: "Carol",
  ...overrides,
});

const makePage = (overrides: Partial<MessagesPage> = {}): MessagesPage => ({
  messages: [makeHistoryMessage()],
  nextBefore: null,
  ...overrides,
});

const makeBiaProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: BIA_ID,
  username: "bia",
  display_name: "Bia Lima",
  bio: "",
  status_text: "",
  avatar_url: "",
  ...overrides,
});

const comeOnline = (userId: string, username: string) =>
  act(() => socket.receive({ type: "user.online", userId, username }));

const makePendingPage = () => {
  let land: (page: MessagesPage) => void = () => undefined;
  const promise = new Promise<MessagesPage>((resolve) => {
    land = resolve;
  });
  return { promise, land };
};

const renderChat = (client = new QueryClient()) => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return renderHook(() => useChat(), { wrapper });
};

const openChat = async (client = new QueryClient()) => {
  const view = renderChat(client);
  await waitFor(() => expect(view.result.current.authed).toBe(true));
  return view;
};

const openChatOnFakeClock = async () => {
  vi.useFakeTimers();
  const view = renderChat();
  await act(() => vi.advanceTimersByTimeAsync(0));
  return view;
};

const setSocketStatus = (view: { rerender: () => void }, status: SocketStatus) => {
  socket.status = status;
  act(() => view.rerender());
};

const reconnect = (view: { rerender: () => void }) => {
  setSocketStatus(view, "open");
  setSocketStatus(view, "closed");
  setSocketStatus(view, "open");
};

beforeEach(() => {
  socket.status = "connecting";
  vi.mocked(listRooms).mockResolvedValue([makeRoom()]);
  vi.mocked(listDMs).mockResolvedValue([]);
  vi.mocked(listDMMessages).mockResolvedValue(makePage());
  vi.mocked(getCurrentUser).mockResolvedValue(makeCurrentUser());
  vi.mocked(getPresence).mockResolvedValue(makePresence());
  vi.mocked(getUserProfile).mockRejectedValue(new TypeError("Failed to fetch"));
  vi.mocked(listMessages).mockResolvedValue(makePage());
  vi.mocked(isPushSupported).mockReturnValue(true);
  vi.mocked(syncPushSubscription).mockResolvedValue("synced");
  vi.mocked(unsubscribePush).mockResolvedValue("unsubscribed");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  window.localStorage.clear();
});

describe("useChat presence resync", () => {
  it("shows the status a member changed while the socket was down", async () => {
    const view = await openChat();
    vi.mocked(getPresence).mockResolvedValue(makePresence({ status_text: "almoçando" }));
    reconnect(view);
    await waitFor(() =>
      expect(view.result.current.profiles[CAROL_ID]?.statusText).toBe("almoçando"),
    );
  });

  it("clears the status a member removed while the socket was down", async () => {
    vi.mocked(getPresence).mockResolvedValue(makePresence({ status_text: "desenhando" }));
    const view = await openChat();
    vi.mocked(getPresence).mockResolvedValue(makePresence());
    reconnect(view);
    await waitFor(() => expect(view.result.current.profiles[CAROL_ID]?.statusText).toBe(""));
  });

  it("renames the author of loaded messages when the history refetch fails", async () => {
    const view = await openChat();
    await waitFor(() => expect(view.result.current.messages[ROOM_ID]).toHaveLength(1));
    vi.mocked(listMessages).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(getPresence).mockResolvedValue(makePresence({ display_name: "Carol Dias" }));
    reconnect(view);
    await waitFor(() =>
      expect(view.result.current.messages[ROOM_ID]?.[0]?.displayName).toBe("Carol Dias"),
    );
  });

  it("asks for the presence again when it fails on load", async () => {
    vi.mocked(getPresence)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(makePresence());
    const view = await openChat();
    await waitFor(() => expect(view.result.current.profiles[CAROL_ID]?.displayName).toBe("Carol"));
    expect(view.result.current.onlineUsers[CAROL_ID]).toEqual({
      userId: CAROL_ID,
      username: "carol",
      online: true,
    });
  });

  it("waits before asking again after a second failure", async () => {
    vi.mocked(getPresence)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(makePresence());
    const view = await openChatOnFakeClock();
    expect(getPresence).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(999));
    expect(getPresence).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(getPresence).toHaveBeenCalledTimes(3);
    expect(view.result.current.profiles[CAROL_ID]?.displayName).toBe("Carol");
  });

  it("stops asking for the presence when the socket drops again", async () => {
    const view = await openChatOnFakeClock();
    vi.mocked(getPresence).mockRejectedValue(new TypeError("Failed to fetch"));
    reconnect(view);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(getPresence).toHaveBeenCalledTimes(2);
    setSocketStatus(view, "closed");
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(getPresence).toHaveBeenCalledTimes(2);
  });

  it("stops asking for the presence after the hook unmounts", async () => {
    vi.mocked(getPresence).mockRejectedValue(new TypeError("Failed to fetch"));
    const view = await openChatOnFakeClock();
    expect(getPresence).toHaveBeenCalledTimes(2);
    view.unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getPresence).toHaveBeenCalledTimes(2);
  });
});

describe("useChat online profiles", () => {
  it("asks for no profile when people it already knows come online", async () => {
    await openChat();
    comeOnline(CAROL_ID, "carol");
    comeOnline(LUAN_ID, "luan");
    comeOnline(CAROL_ID, "carol");
    expect(getUserProfile).not.toHaveBeenCalled();
  });

  it("asks once when the same unknown person comes online twice", async () => {
    vi.mocked(getUserProfile).mockReturnValue(new Promise(() => undefined));
    await openChat();
    comeOnline(BIA_ID, "bia");
    comeOnline(BIA_ID, "bia");
    expect(vi.mocked(getUserProfile).mock.calls.map(([userId]) => userId)).toEqual([BIA_ID]);
  });

  it("shows the profile of an unknown person who comes online", async () => {
    vi.mocked(getUserProfile).mockResolvedValue(makeBiaProfile());
    const view = await openChat();
    comeOnline(BIA_ID, "bia");
    await waitFor(() => expect(view.result.current.profiles[BIA_ID]?.displayName).toBe("Bia Lima"));
  });

  it("aborts the profile request when the hook unmounts", async () => {
    vi.mocked(getUserProfile).mockReturnValue(new Promise(() => undefined));
    const view = await openChat();
    comeOnline(BIA_ID, "bia");
    view.unmount();
    expect(vi.mocked(getUserProfile).mock.calls[0]?.[1].aborted).toBe(true);
  });

  it("aborts the profile request when the session ends", async () => {
    vi.mocked(getUserProfile).mockReturnValue(new Promise(() => undefined));
    await openChat();
    comeOnline(BIA_ID, "bia");
    act(() => socket.expire());
    expect(vi.mocked(getUserProfile).mock.calls[0]?.[1].aborted).toBe(true);
  });
});

describe("useChat history race", () => {
  it("keeps the name a member changed while the history was loading", async () => {
    const page = makePendingPage();
    vi.mocked(listMessages).mockReturnValue(page.promise);
    const view = await openChat();
    await waitFor(() => expect(listMessages).toHaveBeenCalledTimes(1));
    act(() =>
      socket.receive({
        type: "user.profile.updated",
        userId: CAROL_ID,
        username: "carol",
        displayName: "Carol Dias",
        avatarURL: "/api/avatars/carol?v=2",
        statusText: "",
      }),
    );
    await act(async () => page.land(makePage()));
    await waitFor(() =>
      expect(view.result.current.messages[ROOM_ID]?.[0]).toMatchObject({
        displayName: "Carol Dias",
        avatarURL: "/api/avatars/carol?v=2",
      }),
    );
  });
});

describe("useChat session lifecycle", () => {
  it("ignores a superseded load that fails with CancelledError", async () => {
    const client = new QueryClient();
    let rejectInitial: (error: unknown) => void = () => undefined;
    vi.mocked(listRooms)
      .mockImplementationOnce(
        () =>
          new Promise<Room[]>((_, reject) => {
            rejectInitial = reject;
          }),
      )
      .mockResolvedValueOnce([makeRoom()]);
    const view = renderChat(client);

    await waitFor(() => expect(listRooms).toHaveBeenCalledTimes(1));
    client.removeQueries({ queryKey: ["rooms"] });
    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(view.result.current.authed).toBe(true));
    await act(async () => rejectInitial(new CancelledError()));

    expect(view.result.current.authed).toBe(true);
    expect(view.result.current.sessionUnavailable).toBe(false);
  });

  it("shows session unavailable when an active initial load is cancelled", async () => {
    vi.mocked(listRooms).mockRejectedValue(new CancelledError());
    const view = renderChat();

    await waitFor(() => expect(view.result.current.sessionUnavailable).toBe(true));
    expect(view.result.current.authed).toBeNull();
  });

  it("keeps authed and shows session unavailable when an active reload fails with AbortError", async () => {
    const client = new QueryClient();
    const view = await openChat(client);
    client.removeQueries({ queryKey: ["rooms"] });
    vi.mocked(listRooms).mockRejectedValue(new DOMException("Aborted", "AbortError"));

    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(view.result.current.sessionUnavailable).toBe(true));

    expect(view.result.current.authed).toBe(true);
  });

  it("shows the session expired banner when the socket reports expiry", async () => {
    const view = await openChat();

    act(() => socket.expire());

    expect(view.result.current.authed).toBe(false);
    expect(view.result.current.banner).toBe("Sessão encerrada no servidor. Entre novamente.");
  });

  it("ignores a stale successful load after endSession", async () => {
    let resolvePresence: (presence: PresenceSnapshot) => void = () => undefined;
    vi.mocked(getPresence).mockImplementationOnce(
      () =>
        new Promise<PresenceSnapshot>((resolve) => {
          resolvePresence = resolve;
        }),
    );
    const view = renderChat();

    await waitFor(() => expect(getPresence).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => socket.expire());
    await act(async () => resolvePresence(makePresence()));

    expect(view.result.current.authed).toBe(false);
    expect(view.result.current.rooms).toEqual([]);
  });

  it("ignores a stale successful load superseded by a newer authenticate", async () => {
    const client = new QueryClient();
    const staleRoom = makeRoom({ id: "stale-room", name: "antiga" });
    const freshRoom = makeRoom({ id: "fresh-room", name: "nova" });
    let resolvePresence: (presence: PresenceSnapshot) => void = () => undefined;
    vi.mocked(listRooms).mockResolvedValueOnce([staleRoom]).mockResolvedValueOnce([freshRoom]);
    vi.mocked(getPresence)
      .mockImplementationOnce(
        () =>
          new Promise<PresenceSnapshot>((resolve) => {
            resolvePresence = resolve;
          }),
      )
      .mockResolvedValueOnce(makePresence());
    const view = renderChat(client);

    await waitFor(() => expect(getPresence).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    client.removeQueries({ queryKey: ["rooms"] });
    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(view.result.current.rooms).toEqual([freshRoom]));
    await act(async () => resolvePresence(makePresence()));

    expect(view.result.current.rooms).toEqual([freshRoom]);
    expect(view.result.current.authed).toBe(true);
  });

  it("ignores a stale 401 load error after a newer authenticate", async () => {
    const client = new QueryClient();
    let rejectStale: (error: unknown) => void = () => undefined;
    const ensureSpy = vi.spyOn(client, "ensureQueryData");
    ensureSpy
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectStale = reject;
          }),
      )
      .mockResolvedValueOnce(makeCurrentUser())
      .mockResolvedValueOnce([makeRoom()])
      .mockResolvedValueOnce(makeCurrentUser());
    const view = renderChat(client);

    await waitFor(() => expect(ensureSpy).toHaveBeenCalledTimes(2));
    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(view.result.current.authed).toBe(true));
    await act(async () => rejectStale(new ApiError(401, "Token inválido")));

    expect(view.result.current.authed).toBe(true);
    expect(view.result.current.sessionUnavailable).toBe(false);
  });

  it("ignores a stale server error after endSession", async () => {
    const client = new QueryClient();
    let rejectStale: (error: unknown) => void = () => undefined;
    const ensureSpy = vi.spyOn(client, "ensureQueryData");
    ensureSpy
      .mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectStale = reject;
          }),
      )
      .mockResolvedValueOnce(makeCurrentUser());
    const view = renderChat(client);

    await waitFor(() => expect(ensureSpy).toHaveBeenCalledTimes(2));
    act(() => socket.expire());
    await act(async () => rejectStale(new ApiError(500, "Erro interno")));

    expect(view.result.current.authed).toBe(false);
    expect(view.result.current.sessionUnavailable).toBe(false);
  });

  it("aborts the in-flight initial presence request on endSession and authenticate", async () => {
    const signals: AbortSignal[] = [];
    vi.mocked(getPresence).mockImplementation((signal) => {
      signals.push(signal);
      return new Promise(() => undefined);
    });
    const view = renderChat();

    await waitFor(() => expect(signals).toHaveLength(1));
    act(() => socket.expire());
    expect(signals[0]?.aborted).toBe(true);

    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[1]?.aborted).toBe(false);

    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(signals).toHaveLength(3));
    expect(signals[1]?.aborted).toBe(true);
  });

  it("does not let a late pre-login getPresence 401 log out a fresh session", async () => {
    let resolvePresenceFetch: (response: Response) => void = () => undefined;
    let presenceSettled: Promise<PresenceSnapshot> = Promise.resolve(makePresence());
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolvePresenceFetch = resolve;
          }),
      ),
    );
    vi.mocked(getPresence)
      .mockImplementationOnce((signal) => {
        if (!realApi.getPresence) throw new Error("real getPresence not captured");
        presenceSettled = realApi.getPresence(signal);
        return presenceSettled;
      })
      .mockResolvedValueOnce(makePresence());
    const view = renderChat();

    await waitFor(() => expect(getPresence).toHaveBeenCalledTimes(1));
    await act(async () => view.result.current.authenticate("luan"));
    await waitFor(() => expect(view.result.current.authed).toBe(true));
    act(() => view.result.current.showBanner("sessão ativa"));
    await act(async () => {
      resolvePresenceFetch(new Response("Token inválido", { status: 401 }));
      await presenceSettled.catch(() => undefined);
    });

    expect(view.result.current.authed).toBe(true);
    expect(view.result.current.banner).toBe("sessão ativa");
    expect(view.result.current.rooms).toHaveLength(1);
  });
});

describe("useChat web push and deep links", () => {
  it("syncs push subscription on loadSession when notifications are enabled and granted", async () => {
    window.localStorage.setItem("vozzera:notifications-enabled", "1");
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });

    await openChat();

    expect(syncPushSubscription).toHaveBeenCalledWith(true);
  });

  it("does not sync push subscription on loadSession when permission is not granted", async () => {
    window.localStorage.setItem("vozzera:notifications-enabled", "1");
    vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn() });

    await openChat();

    expect(syncPushSubscription).not.toHaveBeenCalled();
  });

  it("syncs push subscription on toggleNotifications enable and disable", async () => {
    vi.stubGlobal("Notification", {
      permission: "granted",
      requestPermission: vi.fn(async () => "granted"),
    });
    const view = await openChat();
    vi.mocked(syncPushSubscription).mockClear();

    await act(async () => {
      await view.result.current.toggleNotifications();
    });
    expect(syncPushSubscription).toHaveBeenCalledWith(false);

    await act(async () => {
      await view.result.current.toggleNotifications();
    });
    expect(syncPushSubscription).toHaveBeenCalledWith(true);
  });

  it("awaits unsubscribePush before calling logout API", async () => {
    const order: string[] = [];
    vi.mocked(unsubscribePush).mockImplementationOnce(async () => {
      order.push("unsubscribePush");
      return "unsubscribed";
    });
    vi.mocked(logoutApi).mockImplementationOnce(async () => {
      order.push("logoutApi");
    });
    const view = await openChat();

    await act(async () => {
      await view.result.current.logout();
    });

    expect(order).toEqual(["unsubscribePush", "logoutApi"]);
  });

  it("clears the local push subscription when session ends via 401", async () => {
    await openChat();
    vi.mocked(unsubscribePush).mockClear();

    act(() => socket.expire());

    expect(unsubscribePush).toHaveBeenCalledWith({ notifyBackend: false });
  });

  it("prefers the room query parameter over localStorage on initial load", async () => {
    const secondRoom = makeRoom({ id: "00000000-0000-4000-8000-000000000002", name: "aleatorio" });
    vi.mocked(listRooms).mockResolvedValue([makeRoom(), secondRoom]);
    window.localStorage.setItem("vozzera:active-room", ROOM_ID);
    window.history.replaceState(null, "", `/?room=${secondRoom.id}`);

    const view = await openChat();

    await waitFor(() => expect(view.result.current.activeRoom?.id).toBe(secondRoom.id));
    window.history.replaceState(null, "", "/");
  });

  it("uses showLocalNotification with room tag and deep link data for incoming messages", async () => {
    window.localStorage.setItem("vozzera:notifications-enabled", "1");
    vi.stubGlobal("Notification", { permission: "granted", requestPermission: vi.fn() });
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    await openChat();

    act(() => {
      socket.receive({
        type: "message",
        action: "created",
        id: "m-1",
        room_id: ROOM_ID,
        user_id: CAROL_ID,
        username: "carol",
        content: "oi",
        created_at: "2026-08-13T00:00:01Z",
      });
    });

    expect(showLocalNotification).toHaveBeenCalledWith("# geral", {
      body: "carol: oi",
      tag: `room:${ROOM_ID}`,
      data: { roomId: ROOM_ID, url: `/?room=${ROOM_ID}` },
    });
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });
});

describe("useChat reactions", () => {
  it("optimistically adds, reconciles, removes, and rolls back on failure", async () => {
    vi.mocked(addReaction).mockResolvedValueOnce({
      emoji: "👍",
      count: 1,
      user_ids: [LUAN_ID],
    });
    vi.mocked(removeReaction).mockRejectedValueOnce(new ApiError(500, "Falhou ao remover."));
    const view = await openChat();
    await waitFor(() => expect(view.result.current.messages[ROOM_ID]).toHaveLength(1));

    await act(async () => view.result.current.toggleReaction(ROOM_ID, "m1", "👍"));
    expect(addReaction).toHaveBeenCalledWith(ROOM_ID, "m1", "👍");
    expect(view.result.current.messages[ROOM_ID]?.[0]?.reactions).toEqual([
      { emoji: "👍", count: 1, user_ids: [LUAN_ID] },
    ]);

    await act(async () => view.result.current.toggleReaction(ROOM_ID, "m1", "👍"));
    expect(removeReaction).toHaveBeenCalledWith(ROOM_ID, "m1", "👍");
    expect(view.result.current.messages[ROOM_ID]?.[0]?.reactions).toEqual([
      { emoji: "👍", count: 1, user_ids: [LUAN_ID] },
    ]);
  });

  it("restores the exact previous count on rollback when count exceeds user_ids length", async () => {
    vi.mocked(listMessages).mockResolvedValueOnce(
      makePage({
        messages: [
          makeHistoryMessage({
            reactions: [{ emoji: "🔥", count: 5, user_ids: [LUAN_ID] }],
          }),
        ],
      }),
    );
    vi.mocked(removeReaction).mockRejectedValueOnce(new ApiError(500, "Falhou ao remover."));
    const view = await openChat();
    await waitFor(() => expect(view.result.current.messages[ROOM_ID]).toHaveLength(1));

    await act(async () => view.result.current.toggleReaction(ROOM_ID, "m1", "🔥"));

    expect(view.result.current.messages[ROOM_ID]?.[0]?.reactions).toEqual([
      { emoji: "🔥", count: 5, user_ids: [LUAN_ID] },
    ]);
  });

  it("applies reaction_added and reaction_removed websocket events", async () => {
    const view = await openChat();
    await waitFor(() => expect(view.result.current.messages[ROOM_ID]).toHaveLength(1));

    act(() =>
      socket.receive({
        type: "reaction",
        action: "added",
        room_id: ROOM_ID,
        message_id: "m1",
        emoji: "🔥",
        user_id: CAROL_ID,
        username: "carol",
        count: 1,
      }),
    );
    expect(view.result.current.messages[ROOM_ID]?.[0]?.reactions).toEqual([
      { emoji: "🔥", count: 1, user_ids: [CAROL_ID] },
    ]);

    act(() =>
      socket.receive({
        type: "reaction",
        action: "removed",
        room_id: ROOM_ID,
        message_id: "m1",
        emoji: "🔥",
        user_id: CAROL_ID,
        username: "carol",
        count: 0,
      }),
    );
    expect(view.result.current.messages[ROOM_ID]?.[0]?.reactions).toEqual([]);
  });
});

describe("useChat voice chat unread", () => {
  it("increments unread when voice chat is closed and clears it on reopen", async () => {
    const voiceRoom = makeRoom({ id: "voice-1", name: "voz", has_voice: true });
    vi.mocked(listRooms).mockResolvedValue([makeRoom(), voiceRoom]);
    const view = await openChat();

    act(() =>
      socket.receive({
        type: "voice.presence.snapshot",
        room_id: voiceRoom.id,
        participants: [{ sid: "PA_1", user_id: LUAN_ID, username: "luan" }],
      }),
    );
    await act(async () => view.result.current.openRoom(voiceRoom));
    act(() => view.result.current.setVoiceChatVisible(true));

    act(() =>
      socket.receive({
        type: "message",
        action: "created",
        id: "m-open",
        room_id: voiceRoom.id,
        user_id: CAROL_ID,
        username: "carol",
        content: "com chat aberto",
        created_at: "2026-08-13T00:01:00Z",
      }),
    );
    expect(view.result.current.unread[voiceRoom.id]).toBeUndefined();

    act(() => view.result.current.setVoiceChatVisible(false));
    act(() =>
      socket.receive({
        type: "message",
        action: "created",
        id: "m-closed",
        room_id: voiceRoom.id,
        user_id: CAROL_ID,
        username: "carol",
        content: "com chat fechado",
        created_at: "2026-08-13T00:02:00Z",
      }),
    );
    expect(view.result.current.unread[voiceRoom.id]).toBe(1);

    await act(async () => view.result.current.openRoom(voiceRoom));
    expect(view.result.current.unread[voiceRoom.id]).toBeUndefined();
  });
});

describe("useChat direct messages", () => {
  const DM_ID = "00000000-0000-4000-8000-000000000101";

  it("upserts a DM row, increments unread on peer message, and clears unread on open", async () => {
    const view = await openChat();

    act(() => {
      socket.receive({
        type: "dm.message.created",
        id: "00000000-0000-4000-8000-000000000901",
        conversation_id: DM_ID,
        user_id: CAROL_ID,
        username: "carol",
        display_name: "Carol",
        avatar_url: "",
        content: "oi no privado",
        created_at: "2026-12-01T12:00:00Z",
        reply_to: null,
        reactions: [],
        attachments: [],
      });
    });

    const dmKey = dmKeyFor(DM_ID);
    expect(view.result.current.dms).toHaveLength(1);
    expect(view.result.current.dms[0]?.id).toBe(DM_ID);
    expect(view.result.current.unread[dmKey]).toBe(1);
    expect(view.result.current.messages[dmKey]?.[0]?.content).toBe("oi no privado");

    await act(async () => {
      await view.result.current.openDM(DM_ID);
    });

    expect(view.result.current.activeDmId).toBe(DM_ID);
    expect(view.result.current.activeRoom).toBeNull();
    expect(view.result.current.unread[dmKey] ?? 0).toBe(0);
  });

  it("keeps room and DM selection mutually exclusive and isolates drafts", async () => {
    const conversation = {
      id: DM_ID,
      peer: { user_id: CAROL_ID, username: "carol", display_name: "Carol", avatar_url: "" },
      last_message: null,
      last_message_at: null,
      created_at: "2026-12-01T10:00:00Z",
    };
    vi.mocked(createOrGetDM).mockResolvedValueOnce(conversation);
    const view = await openChat();
    const room = makeRoom();

    view.result.current.drafts.set(room.id, "rascunho sala");
    view.result.current.drafts.set(dmKeyFor(DM_ID), "rascunho dm");

    await act(async () => {
      await view.result.current.openOrCreateDM(CAROL_ID);
    });
    expect(view.result.current.activeDmId).toBe(DM_ID);
    expect(view.result.current.activeRoom).toBeNull();
    expect(view.result.current.drafts.get(room.id)).toBe("rascunho sala");
    expect(view.result.current.drafts.get(dmKeyFor(DM_ID))).toBe("rascunho dm");

    await act(async () => {
      await view.result.current.openRoom(room);
    });
    expect(view.result.current.activeRoom?.id).toBe(room.id);
    expect(view.result.current.activeDmId).toBeNull();
  });

  it("clears activeDmId on clearActiveDM so subsequent peer messages increment unread", async () => {
    const view = await openChat();

    await act(async () => {
      await view.result.current.openDM(DM_ID);
    });
    expect(view.result.current.activeDmId).toBe(DM_ID);

    act(() => view.result.current.clearActiveDM());
    expect(view.result.current.activeDmId).toBeNull();

    act(() => {
      socket.receive({
        type: "dm.message.created",
        id: "00000000-0000-4000-8000-000000000902",
        conversation_id: DM_ID,
        user_id: CAROL_ID,
        username: "carol",
        display_name: "Carol",
        avatar_url: "",
        content: "ei",
        created_at: "2026-12-01T12:05:00Z",
        reply_to: null,
        reactions: [],
        attachments: [],
      });
    });

    expect(view.result.current.unread[dmKeyFor(DM_ID)]).toBe(1);
  });
});
