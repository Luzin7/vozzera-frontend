// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, Fragment } from "react";
import type { ComponentType, ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Route } from "@/routes/index";
import { useDMAction } from "@/lib/vozzera/use-dm-action";
import type { OnlineUsers } from "@/lib/vozzera/chat";
import type { LiveProfiles, ProfileChanges } from "@/lib/vozzera/live-profiles";
import type { CallParticipant } from "@/lib/vozzera/call-participants";
import type { ChatMessage, Room } from "@/lib/vozzera/types";
import type { RoomJoinFailure } from "@/lib/vozzera/voice-errors";

type CallViewProps = {
  roomName: string;
  tiles: unknown[];
  joinFailure: RoomJoinFailure | null;
  stageHidden: boolean;
  connectionState: "connected" | "reconnecting";
  onRetryJoin: () => void;
  onJoinListenOnly: (() => void) | undefined;
  chatOpen: boolean;
};

const { chat, voice, voiceRoom, widthListeners, callView } = vi.hoisted(() => {
  const voiceRoom: Room = {
    id: "voice-1",
    name: "Voz",
    created_by: null,
    has_voice: true,
    staff_only: false,
    created_at: "2026-01-01T12:00:00Z",
  };
  const textRoom: Room = { ...voiceRoom, id: "text-1", name: "geral", has_voice: false };
  const textMessage: ChatMessage = {
    id: "message-1",
    roomId: textRoom.id,
    userId: "user-2",
    username: "bia",
    content: "Oi, pessoal",
    createdAt: "2026-01-01T12:00:00Z",
    updatedAt: "",
    replyTo: null,
  };
  const voiceMessage: ChatMessage = {
    ...textMessage,
    id: "message-2",
    roomId: voiceRoom.id,
    username: "caio",
    content: "Alguém me ouve?",
  };
  const draftTexts = new Map<string, string>();

  return {
    voiceRoom,
    widthListeners: new Set<() => void>(),
    callView: { props: null as CallViewProps | null },
    chat: {
      username: "ana",
      email: "ana@example.com",
      currentUserId: "user-1",
      authed: true,
      sessionUnavailable: false,
      rooms: [textRoom, voiceRoom],
      dms: [],
      canManageRooms: false,
      canModerateMessages: false,
      activeRoom: textRoom as Room | null,
      activeDmId: null as string | null,
      messages: { [textRoom.id]: [textMessage], [voiceRoom.id]: [voiceMessage] },
      banner: null,
      loadingHistory: false,
      historyStatus: {},
      olderHistory: {},
      drafts: {
        get: (roomId: string) => draftTexts.get(roomId) ?? "",
        set: (roomId: string, text: string) => draftTexts.set(roomId, text),
        clear: (roomId: string) => draftTexts.delete(roomId),
      },
      unread: {},
      unreadMarker: null,
      typingUsers: {},
      voicePresence: {},
      awayPresence: {},
      callSessions: {} as Record<string, number>,
      onlineUsers: {} as OnlineUsers,
      profiles: {} as LiveProfiles,
      applyOwnProfile: vi.fn(),
      socketStatus: "open",
      notificationsEnabled: true,
      soundEnabled: true,
      openRoom: vi.fn(),
      setVoiceChatVisible: vi.fn(),
      openDM: vi.fn(),
      clearActiveDM: vi.fn(),
      openOrCreateDM: vi.fn(),
      toggleReaction: vi.fn(),
      sendMessage: vi.fn(),
      sendDMMessage: vi.fn(),
      setTyping: vi.fn(),
      updateDMMessage: vi.fn(),
      showBanner: vi.fn(),
      dismissBanner: vi.fn(),
    },
    voice: {
      status: "connected",
      connectionState: "connected",
      activeRoomId: voiceRoom.id as string | null,
      awayInfo: null,
      exitNotice: null as { roomId: string; reason: string } | null,
      joinFailure: null as RoomJoinFailure | null,
      error: null,
      participants: [] as CallParticipant[],
      pushToTalkBinding: { label: "" },
      clearError: vi.fn(),
      ensureKrispLoaded: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    },
  };
});

vi.mock("@/lib/vozzera/useChat", () => ({ useChat: () => chat }));
vi.mock("@/lib/vozzera/useVoice", () => ({ useVoice: () => voice }));
vi.mock("@/lib/vozzera/useChangelog", () => ({
  useChangelog: () => ({ shouldShow: false, releases: [], dismiss: vi.fn() }),
}));
vi.mock("@/lib/vozzera/use-inactivity", () => ({
  useInactivity: () => ({ warning: null, continueHere: vi.fn(), handleAwayEnded: vi.fn() }),
}));
vi.mock("@/lib/vozzera/use-app-badge", () => ({
  useAppBadge: () => ({ enabled: false, setEnabled: vi.fn() }),
}));
vi.mock("@/lib/vozzera/use-install-prompt", () => ({
  useInstallPrompt: () => ({ installOption: null, install: vi.fn() }),
}));
vi.mock("@/lib/vozzera/use-voice-mini-window", () => ({
  useVoiceMiniWindow: () => ({ supported: false, isOpen: false, container: null, toggle: vi.fn() }),
}));
vi.mock("@/lib/vozzera/use-voice-shortcuts", () => ({ useVoiceShortcuts: vi.fn() }));
vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ children }: { children: ReactNode }) => children,
  SheetContent: ({ children }: { children: ReactNode }) => children,
  SheetTitle: () => null,
}));
vi.mock("@/components/vozzera/RoomSidebar", () => ({
  RoomSidebar: ({
    onOpenVoiceChat,
    onSelectVoiceRoom,
    onOpenSettings,
  }: {
    onOpenVoiceChat: (room: Room) => void;
    onSelectVoiceRoom: (room: Room) => void;
    onOpenSettings: () => void;
  }) =>
    createElement(
      Fragment,
      null,
      createElement("button", { onClick: () => onOpenVoiceChat(voiceRoom) }, "Abrir chat da sala"),
      createElement(
        "button",
        { onClick: () => onSelectVoiceRoom(voiceRoom) },
        "Entrar na sala de voz",
      ),
      createElement("button", { onClick: onOpenSettings }, "Abrir configurações"),
    ),
}));
vi.mock("@/components/vozzera/MemberList", () => ({
  MemberList: () => {
    const dmAction = useDMAction();
    return createElement(
      "button",
      { onClick: () => dmAction?.onOpenDM("user-2") },
      "Abrir DM teste",
    );
  },
}));
vi.mock("@/components/vozzera/ProfileCardTrigger", () => ({
  ProfileCardTrigger: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/vozzera/VoiceCallView", () => ({
  VoiceCallView: (props: CallViewProps) => {
    callView.props = props;
    return createElement("div", { "data-testid": "call-view" });
  },
}));
vi.mock("@/components/vozzera/ScreenShareDialog", () => ({ ScreenShareDialog: () => null }));
vi.mock("@/components/vozzera/SettingsDialog", () => ({
  SettingsDialog: ({
    open,
    initialSection,
    onProfileSaved,
  }: {
    open: boolean;
    initialSection?: string;
    onProfileSaved?: (changes: ProfileChanges) => void;
  }) =>
    open
      ? createElement(
          "div",
          { role: "dialog", "aria-label": `Configurações: ${initialSection}` },
          createElement(
            "button",
            { onClick: () => onProfileSaved?.({ displayName: "Ana Souza" }) },
            "Salvar perfil",
          ),
        )
      : null,
}));
vi.mock("@/components/vozzera/CommandPalette", () => ({ CommandPalette: () => null }));
vi.mock("@/components/vozzera/CreateRoomDialog", () => ({
  CreateRoomDialog: ({ open }: { open: boolean }) =>
    open ? createElement("div", { role: "dialog", "aria-label": "Nova sala" }) : null,
}));
vi.mock("@/components/vozzera/WhatsNewDialog", () => ({ WhatsNewDialog: () => null }));
vi.mock("@/components/vozzera/NotificationsNudge", () => ({ NotificationsNudge: () => null }));

const Index = Route.options.component as ComponentType;

const setViewportWidth = (width: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
  act(() => widthListeners.forEach((listener) => listener()));
};

const routeElement = () =>
  createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Index));

const renderRouteAt = (width: number) => {
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: (_event: string, listener: () => void) => widthListeners.add(listener),
    removeEventListener: (_event: string, listener: () => void) => widthListeners.delete(listener),
  }));
  setViewportWidth(width);
  return render(routeElement());
};

const renderCallAt = (width: number) => {
  const view = renderRouteAt(width);
  fireEvent.click(screen.getByRole("button", { name: "Entrar na sala de voz" }));
  return view;
};

const dropSocket = (view: RenderResult) => {
  chat.socketStatus = "connecting";
  view.rerender(routeElement());
};

const callViewProps = async () => {
  await screen.findByTestId("call-view");
  return callView.props as CallViewProps;
};

const renderCallChatAt = (width: number) => {
  const view = renderRouteAt(width);
  fireEvent.click(screen.getByRole("button", { name: "Abrir chat da sala" }));
  return view;
};

afterEach(() => {
  cleanup();
  widthListeners.clear();
  callView.props = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("text chat reply", () => {
  it("sends the message with the reply reference and clears the banner", () => {
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
    fireEvent.change(screen.getByPlaceholderText("Conversar em #geral"), {
      target: { value: "Olá" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(chat.sendMessage).toHaveBeenCalledWith("text-1", "Olá", "message-1", undefined);
    expect(screen.queryByText("Respondendo a @bia")).toBeNull();
  });

  it("cancels the reply with Escape in the composer", () => {
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
    expect(screen.getByText("Respondendo a @bia")).toBeTruthy();
    fireEvent.keyDown(screen.getByPlaceholderText("Conversar em #geral"), { key: "Escape" });
    expect(screen.queryByText("Respondendo a @bia")).toBeNull();
  });
});

describe("call chat mount", () => {
  it.each([390, 767])("mounts a single call chat in the main column at %ipx", (width) => {
    const view = renderCallChatAt(width);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
    expect(view.container.querySelectorAll("main aside")).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByPlaceholderText("Conversar em #Voz"));
  });

  it("mounts a single call chat beside the main column at 768px", () => {
    const view = renderCallChatAt(768);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
    expect(view.container.querySelectorAll("main aside")).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByPlaceholderText("Conversar em #Voz"));
  });

  it("keeps a single call chat when the width crosses 768px", () => {
    const view = renderCallChatAt(767);
    setViewportWidth(768);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
    expect(view.container.querySelectorAll("main aside")).toHaveLength(0);
    setViewportWidth(767);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
    expect(view.container.querySelectorAll("main aside")).toHaveLength(1);
  });
});

describe("call chat reply", () => {
  it("keeps the pending reply when the width crosses 768px", () => {
    renderCallChatAt(767);
    fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
    setViewportWidth(768);
    expect(screen.getByText("Respondendo a @caio")).toBeTruthy();
  });

  it("keeps the pending reply when the call chat closes and reopens", () => {
    renderCallChatAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
    fireEvent.click(
      within(screen.getByRole("complementary")).getByRole("button", {
        name: "Fechar chat da chamada",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir chat da sala" }));
    expect(screen.getByText("Respondendo a @caio")).toBeTruthy();
  });
});

describe("server without rooms", () => {
  const rooms = chat.rooms;
  const activeRoom = chat.activeRoom;

  afterEach(() => {
    chat.rooms = rooms;
    chat.activeRoom = activeRoom;
    chat.canManageRooms = false;
  });

  it("opens the room dialog from the empty state", () => {
    chat.rooms = [];
    chat.activeRoom = null;
    chat.canManageRooms = true;
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Criar sala" }));
    expect(screen.getByRole("dialog", { name: "Nova sala" })).toBeTruthy();
  });
});

describe("call header", () => {
  afterEach(() => {
    chat.callSessions = {};
  });

  it("shows the call room and its time", () => {
    chat.callSessions = { "voice-1": Date.now() - 65_400 };
    renderCallChatAt(390);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Voz");
    expect(screen.getByRole("timer", { name: "Duração da chamada" }).textContent).toBe("01:05");
  });

  it("leaves the room and its time to the stage on mobile", () => {
    chat.callSessions = { "voice-1": Date.now() - 65_400 };
    renderCallAt(390);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Chamada de voz");
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("keeps the room in the header on desktop without a second timer", () => {
    chat.callSessions = { "voice-1": Date.now() - 65_400 };
    renderCallAt(1024);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Voz");
    expect(screen.queryByRole("timer")).toBeNull();
  });
});

describe("call join failure", () => {
  const failure: RoomJoinFailure = {
    title: "O navegador bloqueou o microfone",
    detail: "Libere o acesso nas permissões do site e tente de novo.",
    roomId: "voice-1",
    canListenOnly: true,
  };

  beforeEach(() => {
    voice.status = "idle";
    voice.activeRoomId = null;
    voice.joinFailure = failure;
  });

  afterEach(() => {
    voice.status = "connected";
    voice.activeRoomId = voiceRoom.id;
    voice.joinFailure = null;
  });

  it("keeps the call view on the room that failed", async () => {
    renderCallAt(1024);
    const props = await callViewProps();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Voz");
    expect(props.roomName).toBe("Voz");
    expect(props.joinFailure).toBe(failure);
  });

  it("retries the join for that room", async () => {
    renderCallAt(1024);
    const props = await callViewProps();
    voice.connect.mockClear();
    props.onRetryJoin();
    expect(voice.connect.mock.calls).toEqual([["voice-1"]]);
  });

  it("joins that room listening only", async () => {
    renderCallAt(1024);
    const props = await callViewProps();
    voice.connect.mockClear();
    props.onJoinListenOnly?.();
    expect(voice.connect.mock.calls).toEqual([["voice-1", { listenOnly: true }]]);
  });

  it("offers no listening only when the microphone is not the cause", async () => {
    voice.joinFailure = { ...failure, canListenOnly: false };
    renderCallAt(1024);
    const props = await callViewProps();
    expect(props.onJoinListenOnly).toBeUndefined();
  });

  it("stays on the text room when another room failed", () => {
    voice.joinFailure = { ...failure, roomId: "voice-2" };
    renderCallAt(1024);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("#geral");
  });
});

describe("call tiles", () => {
  afterEach(() => {
    voice.participants = [];
    chat.profiles = {};
  });

  it("carries the profile name and the username of each person", async () => {
    voice.participants = [{ identity: "user-1", name: "ana", isLocal: true }];
    chat.profiles = {
      "user-1": {
        userId: "user-1",
        username: "ana",
        displayName: "Ana Souza",
        avatarURL: "/api/avatars/user-1",
        statusText: "",
      },
    };
    renderCallAt(1024);
    const props = await callViewProps();
    expect(props.tiles).toEqual([
      {
        identity: "user-1",
        name: "Ana Souza",
        username: "ana",
        isLocal: true,
        isAway: false,
        avatarURL: "/api/avatars/user-1",
      },
    ]);
  });
});

describe("call chat on mobile", () => {
  afterEach(() => {
    voice.status = "connected";
    voice.activeRoomId = voiceRoom.id;
    voice.exitNotice = null;
  });

  it("keeps the call controls mounted with the chat open at 390px", async () => {
    renderCallChatAt(390);
    const props = await callViewProps();
    expect(props.stageHidden).toBe(true);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
  });

  it("shows the whole stage at 390px without the chat", async () => {
    renderCallAt(390);
    const props = await callViewProps();
    expect(props.stageHidden).toBe(false);
    expect(screen.queryByText("Chat da chamada")).toBeNull();
  });

  it("keeps the stage beside the chat on desktop", async () => {
    renderCallChatAt(1024);
    const props = await callViewProps();
    expect(props.stageHidden).toBe(false);
    expect(screen.getAllByText("Chat da chamada")).toHaveLength(1);
  });

  it("puts an exit notice in front of the mobile chat", async () => {
    voice.status = "idle";
    voice.activeRoomId = null;
    voice.exitNotice = { roomId: "voice-1", reason: "connection" };
    renderCallChatAt(390);
    const props = await callViewProps();
    expect(props.stageHidden).toBe(false);
    expect(screen.queryByText("Chat da chamada")).toBeNull();
  });
});

describe("reconnect banner", () => {
  afterEach(() => {
    chat.socketStatus = "open";
    voice.connectionState = "connected";
  });

  it("shows while the socket is down and the call holds", () => {
    const view = renderCallAt(1024);
    dropSocket(view);
    expect(screen.getAllByText("Reconectando…")).toHaveLength(1);
  });

  it("leaves the reconnect line to the call stage", () => {
    voice.connectionState = "reconnecting";
    const view = renderCallAt(1024);
    dropSocket(view);
    expect(screen.queryByText("Reconectando…")).toBeNull();
  });

  it("leaves the reconnect line to the control strip over the mobile call chat", async () => {
    voice.connectionState = "reconnecting";
    const view = renderCallChatAt(390);
    dropSocket(view);
    const props = await callViewProps();
    expect(props.stageHidden).toBe(true);
    expect(props.connectionState).toBe("reconnecting");
    expect(screen.queryByText("Reconectando…")).toBeNull();
  });
});

describe("settings entry", () => {
  it("opens on the profile from the sidebar", async () => {
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Abrir configurações" }));
    expect(await screen.findByRole("dialog", { name: "Configurações: profile" })).toBeTruthy();
  });

  it("applies the saved profile to the own panel and messages right away", async () => {
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Abrir configurações" }));
    fireEvent.click(await screen.findByRole("button", { name: "Salvar perfil" }));
    expect(chat.applyOwnProfile).toHaveBeenCalledWith({ displayName: "Ana Souza" });
  });
});

describe("call settings entry", () => {
  afterEach(() => {
    chat.canManageRooms = false;
  });

  it("gives a moderator no settings entry in the call header or controls", async () => {
    chat.canManageRooms = true;
    renderCallAt(1024);
    const props = await callViewProps();
    expect("onOpenVoiceSettings" in props).toBe(false);
    expect(screen.queryByRole("button", { name: "Configurações da chamada" })).toBeNull();
  });
});

describe("call chat mascot", () => {
  it("tells the stage when the call chat is docked beside it", async () => {
    renderCallChatAt(1024);
    const props = await callViewProps();
    expect(props.chatOpen).toBe(true);
  });

  it("tells the stage when the call chat is closed", async () => {
    renderCallAt(1024);
    const props = await callViewProps();
    expect(props.chatOpen).toBe(false);
  });
});

describe("room deep link and service worker OPEN_ROOM", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("syncs the active room into the ?room= search parameter", () => {
    window.history.replaceState(null, "", "/");
    renderRouteAt(1024);

    expect(window.location.search).toBe("?room=text-1");
  });

  it("switches to the requested room without auto-joining voice when the service worker posts OPEN_ROOM", () => {
    const previousActiveVoiceRoomId = voice.activeRoomId;
    voice.activeRoomId = null;
    const listeners = new Set<(event: MessageEvent) => void>();
    const serviceWorker = {
      addEventListener: (type: string, handler: (event: MessageEvent) => void) => {
        if (type === "message") listeners.add(handler);
      },
      removeEventListener: (type: string, handler: (event: MessageEvent) => void) => {
        if (type === "message") listeners.delete(handler);
      },
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: serviceWorker,
    });

    try {
      renderRouteAt(1024);
      act(() => {
        listeners.forEach((listener) =>
          listener(new MessageEvent("message", { data: { type: "OPEN_ROOM", roomId: "text-1" } })),
        );
      });
      expect(chat.openRoom).toHaveBeenCalledWith(expect.objectContaining({ id: "text-1" }));

      act(() => {
        listeners.forEach((listener) =>
          listener(new MessageEvent("message", { data: { type: "OPEN_ROOM", roomId: "voice-1" } })),
        );
      });
      expect(chat.openRoom).toHaveBeenCalledWith(expect.objectContaining({ id: "voice-1" }));
      expect(voice.connect).not.toHaveBeenCalled();
    } finally {
      voice.activeRoomId = previousActiveVoiceRoomId;
    }
  });

  it("reveals a voice room chat without auto-joining when loaded with ?room=<voiceId>", () => {
    const previousActiveVoiceRoomId = voice.activeRoomId;
    voice.activeRoomId = null;
    window.history.replaceState(null, "", "/?room=voice-1");

    try {
      renderRouteAt(1024);
      expect(chat.openRoom).toHaveBeenCalledWith(expect.objectContaining({ id: "voice-1" }));
      expect(voice.connect).not.toHaveBeenCalled();
    } finally {
      voice.activeRoomId = previousActiveVoiceRoomId;
    }
  });
});

describe("call header unread badge", () => {
  afterEach(() => {
    chat.unread = {};
  });

  it("highlights the header chat button and shows the unread count", () => {
    chat.unread = { "voice-1": 4 };
    renderCallAt(1024);
    const button = screen.getByRole("button", { name: "Abrir chat da chamada (4 não lidas)" });
    expect(button.className).toContain("text-primary");
    expect(within(button).getByText("4")).toBeTruthy();
  });
});

describe("direct message navigation guards", () => {
  it("keeps the current view and reply intact when openOrCreateDM fails", async () => {
    chat.openOrCreateDM.mockResolvedValueOnce(null);
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
    expect(screen.getByText("Respondendo a @bia")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Abrir DM teste" }));
      await Promise.resolve();
    });

    expect(chat.openOrCreateDM).toHaveBeenCalledWith("user-2");
    expect(screen.getByText("Respondendo a @bia")).toBeTruthy();
  });

  it("clears the active DM when selecting a voice room", () => {
    renderRouteAt(1024);
    fireEvent.click(screen.getByRole("button", { name: "Entrar na sala de voz" }));
    expect(chat.clearActiveDM).toHaveBeenCalledTimes(1);
  });
});
