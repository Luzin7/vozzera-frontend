// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ParticipantMenu } from "@/components/vozzera/ParticipantMenu";
import { useIsMobile } from "@/hooks/use-mobile";
import { getUserProfile } from "@/lib/vozzera/api";
import type { UserProfile } from "@/lib/vozzera/profile";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  getUserProfile: vi.fn(),
}));

type MenuProps = ComponentProps<typeof ParticipantMenu>;

const makeProps = (overrides: Partial<MenuProps> = {}): MenuProps => ({
  name: "Carol Dias",
  username: "carol",
  volume: 1,
  screenShareVolume: 1,
  locallyMuted: false,
  screenShareLocallyMuted: false,
  isMuted: false,
  isStreaming: false,
  identity: "user-2",
  onSetVolume: vi.fn(),
  onSetScreenShareVolume: vi.fn(),
  onToggleLocalMute: vi.fn(),
  onToggleLocalScreenShareMute: vi.fn(),
  ...overrides,
});

const makeProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
  id: "user-2",
  username: "carol",
  display_name: "Carol Dias",
  bio: "Ilustradora.",
  status_text: "",
  avatar_url: "",
  ...overrides,
});

const trigger = () => screen.getByRole("button", { name: "Ajustar volume de Carol Dias" });
const profileButton = () => screen.getByRole("button", { name: "Ver perfil de Carol Dias" });

const openMenu = (isMobile: boolean, overrides: Partial<MenuProps> = {}) => {
  vi.mocked(useIsMobile).mockReturnValue(isMobile);
  render(createElement(ParticipantMenu, makeProps(overrides)));
  fireEvent.click(trigger());
};

const openProfileCard = async () => {
  openMenu(false);
  fireEvent.click(profileButton());
  await screen.findByText("Ilustradora.");
};

const openProfileSheet = async () => {
  openMenu(true);
  fireEvent.click(profileButton());
  await screen.findByText("Ilustradora.");
};

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 20));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.mocked(getUserProfile).mockResolvedValue(makeProfile());
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("ParticipantMenu", () => {
  it("opens beside the row on desktop", () => {
    openMenu(false);
    expect(screen.getByRole("dialog").getAttribute("data-side")).toBe("right");
  });

  it("opens below the row on mobile", () => {
    openMenu(true);
    expect(screen.getByRole("dialog").getAttribute("data-side")).toBe("bottom");
  });

  it("drops the native tooltip", () => {
    openMenu(false);
    expect(trigger().hasAttribute("title")).toBe(false);
  });
});

describe("ParticipantMenu profile", () => {
  it("offers the profile under the volume controls", () => {
    openMenu(false);
    expect(profileButton().textContent).toBe("Ver perfil");
  });

  it("opens the profile card of that person", async () => {
    openMenu(false);
    fireEvent.click(profileButton());
    expect(await screen.findByText("Ilustradora.")).toBeTruthy();
    expect(vi.mocked(getUserProfile).mock.calls[0]?.[0]).toBe("user-2");
  });

  it("opens the profile card as a sheet on mobile", async () => {
    openMenu(true);
    fireEvent.click(profileButton());
    expect(await screen.findByText("Perfil de Carol Dias")).toBeTruthy();
  });

  it("closes the volume menu before the card opens", async () => {
    openMenu(false);
    fireEvent.click(profileButton());
    expect(screen.queryByRole("dialog")).toBeNull();
    await screen.findByText("Ilustradora.");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
  });

  it("opens the card where the menu was", async () => {
    await openProfileCard();
    expect(screen.getByRole("dialog").getAttribute("data-side")).toBe("right");
  });

  it("moves focus into the card", async () => {
    await openProfileCard();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });

  it("returns focus to the row when the card closes", async () => {
    await openProfileCard();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("returns focus to the row when the sheet closes", async () => {
    await openProfileSheet();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves focus alone when the card is dismissed from outside", async () => {
    await openProfileCard();
    await settleFocusTimers();
    fireEvent.pointerDown(document.body, { button: 0 });
    fireEvent.click(document.body);
    await settleFocusTimers();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

describe("ParticipantMenu anchor", () => {
  it("anchors to a spot inside the trigger when the caller gives one", () => {
    openMenu(false, { anchorClassName: "tile-corner" });
    expect(trigger().querySelector("span.tile-corner")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("anchors to the trigger itself by default", () => {
    openMenu(false);
    expect(trigger().querySelector("span")).toBeNull();
  });
});
