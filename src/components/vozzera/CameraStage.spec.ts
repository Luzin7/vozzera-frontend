// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraStage } from "@/components/vozzera/CameraStage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("CameraStage", () => {
  it("prioriza o vídeo do participante selecionado", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const onPrioritizeCamera = vi.fn();
    const participants = ["Ana", "Bia", "Caio", "Dani"].map((name) => ({
      identity: name.toLowerCase(),
      name,
      isLocal: false,
      isAway: false,
      cameraOn: true,
      isMuted: false,
      isStreaming: false,
      volume: 1,
      screenShareVolume: 1,
    }));
    render(
      createElement(CameraStage, {
        participants,
        cameraOn: false,
        onPrioritizeCamera,
        menuActions: {
          onSetVolume: vi.fn(),
          onSetScreenShareVolume: vi.fn(),
          onToggleLocalMute: vi.fn(),
          onToggleLocalScreenShareMute: vi.fn(),
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Selecionar Dani no palco" }));
    expect(onPrioritizeCamera).toHaveBeenLastCalledWith("dani");
  });
});
