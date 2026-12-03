// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ParticipantTile } from "@/components/vozzera/ParticipantTile";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

type TileProps = ComponentProps<typeof ParticipantTile>;

const makeProps = (overrides: Partial<TileProps> = {}): TileProps => ({
  identity: "user-2",
  name: "Carol Dias",
  isLocal: false,
  isAway: false,
  layoutClassName: "",
  isSpeaking: false,
  isMuted: false,
  isDeafened: false,
  isLocallyInaudible: false,
  quality: undefined,
  liveShareName: undefined,
  isWatchPending: false,
  volume: 1,
  screenShareVolume: 1,
  isStreaming: false,
  onSetVolume: vi.fn(),
  onSetScreenShareVolume: vi.fn(),
  onToggleLocalMute: vi.fn(),
  onToggleLocalScreenShareMute: vi.fn(),
  onWatchShare: vi.fn(),
  onStopWatchingShare: vi.fn(),
  ...overrides,
});

const renderTile = (props: TileProps) => render(createElement(ParticipantTile, props));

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

describe("ParticipantTile avatar", () => {
  it("derives the avatar from the username", () => {
    renderTile(makeProps({ username: "zeca" }));
    expect(screen.getByText("ZE")).toBeTruthy();
    expect(screen.queryByText("CA")).toBeNull();
  });

  it("falls back to the name without a username", () => {
    renderTile(makeProps());
    expect(screen.getByText("CA")).toBeTruthy();
  });

  it("derives the away avatar from the username", () => {
    renderTile(makeProps({ isAway: true, username: "zeca" }));
    expect(screen.getByText("ZE")).toBeTruthy();
  });
});

describe("ParticipantTile speaking", () => {
  it("names who is speaking for screen readers", () => {
    renderTile(makeProps({ isSpeaking: true }));
    expect(screen.getByText("Carol Dias está falando")).toBeTruthy();
  });

  it("outlines the whole tile while speaking", () => {
    renderTile(makeProps({ isSpeaking: true }));
    expect(screen.getByRole("article").className).toContain("border-primary");
  });

  it("stays quiet when nobody speaks", () => {
    renderTile(makeProps());
    expect(screen.queryByText("Carol Dias está falando")).toBeNull();
    expect(screen.getByRole("article").className).not.toContain("border-primary");
  });
});

describe("ParticipantTile alignment", () => {
  it("centres the person in the tile", () => {
    renderTile(makeProps());
    expect(screen.getByRole("article").className).toContain("justify-center");
    expect(screen.getByRole("article").className).not.toContain("justify-start");
  });

  it("centres an away person the same way", () => {
    renderTile(makeProps({ isAway: true }));
    expect(screen.getByRole("article").className).toContain("justify-center");
  });

  it("pins the status icons to the tile corner, out of the centred column", () => {
    renderTile(makeProps({ isMuted: true }));
    const status = screen.getByLabelText("Mic mutado").parentElement;
    expect(status?.parentElement).toBe(screen.getByRole("article"));
    expect(status?.className).toContain("absolute");
  });

  it("lets the tile grow with its content instead of squashing the avatar", () => {
    renderTile(makeProps());
    expect(screen.getByRole("article").className).not.toContain("min-h-");
    expect(screen.getByText("CA").className).toContain("shrink-0");
  });
});

describe("ParticipantTile status", () => {
  it("names a muted microphone", () => {
    renderTile(makeProps({ isMuted: true }));
    expect(screen.getByLabelText("Mic mutado")).toBeTruthy();
  });

  it("offers the volume menu for other people", () => {
    renderTile(makeProps());
    expect(screen.getByRole("button", { name: "Ajustar volume de Carol Dias" })).toBeTruthy();
  });

  it("offers the profile from the tile menu", () => {
    renderTile(makeProps({ username: "carol" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajustar volume de Carol Dias" }));
    expect(screen.getByRole("button", { name: "Ver perfil de Carol Dias" })).toBeTruthy();
  });

  it("keeps the menu anchor in the tile corner", () => {
    renderTile(makeProps());
    const anchor = screen
      .getByRole("button", { name: "Ajustar volume de Carol Dias" })
      .querySelector("span[aria-hidden='true']");
    expect(anchor?.className).toContain("absolute left-2 top-2 h-0 w-0");
  });

  it("hides the volume menu on the own tile", () => {
    renderTile(makeProps({ isLocal: true }));
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("ParticipantTile away", () => {
  it("says in plain text that the person is away", () => {
    renderTile(makeProps({ isAway: true }));
    expect(screen.getByText("Ausente, não está ouvindo")).toBeTruthy();
  });

  it("does not rely on a native tooltip", () => {
    renderTile(makeProps({ isAway: true }));
    expect(screen.getByRole("article").getAttribute("title")).toBeNull();
  });
});
