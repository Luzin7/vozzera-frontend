// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CompactParticipant } from "@/components/vozzera/CompactParticipant";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

type CompactProps = ComponentProps<typeof CompactParticipant>;

const makeProps = (overrides: Partial<CompactProps> = {}): CompactProps => ({
  identity: "user-2",
  name: "Carol Dias",
  username: "carol",
  isLocal: false,
  isAway: false,
  isMuted: false,
  isDeafened: false,
  isLocallyInaudible: false,
  quality: undefined,
  volume: 1,
  screenShareVolume: 1,
  isStreaming: false,
  onSetVolume: vi.fn(),
  onSetScreenShareVolume: vi.fn(),
  onToggleLocalMute: vi.fn(),
  onToggleLocalScreenShareMute: vi.fn(),
  ...overrides,
});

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

describe("CompactParticipant menu", () => {
  it("offers the profile from the strip menu", () => {
    render(createElement("ul", null, createElement(CompactParticipant, makeProps())));
    fireEvent.click(screen.getByRole("button", { name: "Ajustar volume de Carol Dias" }));
    expect(screen.getByRole("button", { name: "Ver perfil de Carol Dias" })).toBeTruthy();
  });
});
