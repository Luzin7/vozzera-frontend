// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppProviders } from "@/components/vozzera/AppProviders";
import { RoomSidebar } from "@/components/vozzera/RoomSidebar";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

const noop = () => {};
const textRoom = { id: "t1", name: "geral", has_voice: false };
const voiceRoom = { id: "v1", name: "resenha", has_voice: true };
const baseProps = {
  rooms: [textRoom, voiceRoom],
  activeRoomId: "t1",
  visibleVoiceRoomId: null,
  onSelectRoom: noop,
  onSelectVoiceRoom: noop,
  onCreateRoom: noop,
  canManageRooms: true,
  onOpenVoiceChat: noop,
  onOpenRoomSettings: noop,
  voiceChatOpen: false,
  settingsRoomId: null,
  onOpenSettings: noop,
  username: "ana",
  status: "open",
  voiceStatus: "connected",
  voiceRoomId: "v1",
  voiceParticipants: [],
  voicePresence: { v1: [{ sid: "PA_1", user_id: "u1", username: "ana" }] },
  awayPresence: {},
  callSessions: { v1: Date.parse("2026-11-15T10:00:00.000Z") },
  micEnabled: true,
  onToggleMic: noop,
  onLeaveVoice: noop,
  unread: {},
  volumes: {},
  screenShareVolumes: {},
  onSetVolume: noop,
  onSetScreenShareVolume: noop,
  onToggleLocalMute: noop,
  onToggleLocalScreenShareMute: noop,
  screenShareEnabled: false,
  onToggleScreenShare: noop,
  screenShares: [],
  mutedParticipants: {},
  deafenedParticipants: {},
  deafen: false,
  onToggleDeafen: noop,
};

const renderSidebar = (overrides: Record<string, unknown> = {}) =>
  render(
    createElement(
      AppProviders,
      null,
      createElement(RoomSidebar, { ...baseProps, ...overrides } as never),
    ),
  );

const leaveButton = () => screen.getByRole("button", { name: "Sair da chamada" });
const voiceRow = () => screen.getByRole("button", { name: /^resenha/ });
const callTime = () => within(voiceRow()).queryByLabelText(/Duração da chamada/);

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RoomSidebar brand", () => {
  it("shows the Fantasma glyph next to the name", () => {
    const view = renderSidebar();

    expect(view.container.querySelector("img")?.getAttribute("src")).toBe(
      "/mascot/fantasma-glifo.svg",
    );
  });

  it("labels the sections in sentence case", () => {
    renderSidebar();

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Texto",
      "Voz",
    ]);
  });
});

describe("RoomSidebar call panel", () => {
  it("shows the controls while another room is on screen", () => {
    renderSidebar();

    expect(screen.getByText("Voz conectada")).toBeTruthy();
  });

  it("leaves the controls to the call view while the call is on screen", () => {
    renderSidebar({ visibleVoiceRoomId: "v1" });

    expect(screen.queryByText("Voz conectada")).toBeNull();
  });

  it("paints only the leave button solid red", () => {
    renderSidebar({ micEnabled: false, deafen: true });

    expect(leaveButton().className).toContain("bg-destructive");
    expect(screen.getByRole("button", { name: /^Desmutar/ }).className).not.toContain(
      "bg-destructive",
    );
    expect(screen.getByRole("button", { name: /^Parar de ensurdecer/ }).className).not.toContain(
      "bg-destructive",
    );
  });

  it("marks muted and deafened with a red icon", () => {
    renderSidebar({ micEnabled: false, deafen: true });

    expect(screen.getByRole("button", { name: /^Desmutar/ }).className).toContain(
      "text-destructive",
    );
    expect(screen.getByRole("button", { name: /^Parar de ensurdecer/ }).className).toContain(
      "text-destructive",
    );
  });
});

describe("RoomSidebar voice row", () => {
  it("reserves room for both row actions while connected as staff", () => {
    renderSidebar();

    expect(voiceRow().className).toContain("pr-[4.5rem]");
  });

  it("reserves room for one row action while connected as member", () => {
    renderSidebar({ canManageRooms: false });

    expect(voiceRow().className).toContain("pr-10");
  });

  it("shows the call time while connected", () => {
    renderSidebar();

    expect(callTime()).not.toBeNull();
  });

  it("swaps the call time for a connecting mark while joining", () => {
    renderSidebar({ voiceStatus: "connecting" });

    expect(voiceRow().textContent).toContain("Conectando…");
    expect(callTime()).toBeNull();
  });

  it("highlights the call chat action button and shows an unread badge", () => {
    renderSidebar({ unread: { v1: 3 } });

    const chatButton = screen.getByRole("button", {
      name: "Chat da chamada resenha (3 não lidas)",
    });
    expect(chatButton.className).toContain("text-primary");
    expect(within(chatButton).getByText("3")).toBeTruthy();
  });
});

describe("RoomSidebar live profiles", () => {
  const profiles = {
    u1: {
      userId: "u1",
      username: "ana",
      displayName: "Ana Souza",
      avatarURL: "/api/avatars/u1?v=2",
      statusText: "",
    },
  };

  it("shows the saved name and avatar in the own panel", () => {
    const view = renderSidebar({ currentUserId: "u1", profiles, voicePresence: {} });

    expect(screen.getByText("Ana Souza")).toBeTruthy();
    expect(view.container.querySelector('img[src$="/api/avatars/u1?v=2"]')).toBeTruthy();
  });

  it("shows the saved name of who is in a call", () => {
    renderSidebar({ profiles, voiceStatus: "idle", voiceRoomId: null });

    expect(
      within(screen.getByRole("list", { name: "Participantes na chamada" })).getByText("Ana Souza"),
    ).toBeTruthy();
  });

  it("shows the saved name and avatar in the connected call rows", () => {
    const view = renderSidebar({
      profiles,
      voiceParticipants: [{ identity: "u1", name: "ana", isLocal: true }],
    });

    expect(screen.getByText("Ana Souza")).toBeTruthy();
    expect(view.container.querySelector('img[src$="/api/avatars/u1?v=2"]')).toBeTruthy();
  });
});

describe("RoomSidebar call row menu", () => {
  it("offers the profile from the menu of who is in the call", () => {
    renderSidebar({ voiceParticipants: [{ identity: "u2", name: "bia", isLocal: false }] });
    fireEvent.click(screen.getByRole("button", { name: "Ajustar volume de bia" }));
    expect(screen.getByRole("button", { name: "Ver perfil de bia" })).toBeTruthy();
  });
});

describe("RoomSidebar direct messages", () => {
  it("renders DM row with unread badge and invokes onSelectDM", () => {
    const onSelectDM = vi.fn();
    const dm = {
      id: "dm-1",
      peer: { user_id: "u2", username: "carol", display_name: "Carol Dias", avatar_url: "" },
      last_message: null,
      last_message_at: null,
      created_at: "2026-12-01T10:00:00Z",
    };

    renderSidebar({
      dms: [dm],
      unread: { "dm:dm-1": 3 },
      onSelectDM,
    });

    expect(screen.getByText("Mensagens diretas")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Carol Dias/ }));
    expect(onSelectDM).toHaveBeenCalledWith(dm);
  });
});
