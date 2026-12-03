// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalVideoTrack } from "livekit-client";
import type { Room } from "livekit-client";
import { useCamera } from "@/lib/vozzera/use-camera";

vi.mock("livekit-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("livekit-client")>()),
  createLocalVideoTrack: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useCamera lifecycle", () => {
  it("termina a ativação quando a sala já não existe", async () => {
    const roomRef = { current: null };
    const { result } = renderHook(() => useCamera({ roomRef, deviceCount: 1 }));
    await act(async () => result.current.toggle());
    expect(result.current.cameraOn).toBe(false);
  });

  it("habilita a câmera escolhida sem ultrapassar o limite do celular", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const publications = Array.from({ length: 4 }, () => ({ isMuted: false, setEnabled: vi.fn() }));
    const remoteParticipants = new Map(
      publications.map((publication, index) => [
        `remote-${index}`,
        { identity: `remote-${index}`, getTrackPublication: () => publication },
      ]),
    );
    const roomRef = { current: { remoteParticipants } as unknown as Room };
    const { result } = renderHook(() => useCamera({ roomRef, deviceCount: null }));
    act(() => result.current.prioritizeCamera("remote-3"));
    expect(publications[3]?.setEnabled).toHaveBeenLastCalledWith(true);
    expect(publications[2]?.setEnabled).toHaveBeenLastCalledWith(false);
  });

  it("não restaura o estado após troca de câmera concluir depois da saída", async () => {
    let resolveSwitch: (value: boolean) => void = () => undefined;
    const pendingSwitch = new Promise<boolean>((resolve) => {
      resolveSwitch = resolve;
    });
    const mediaTrack = {
      getSettings: () => ({ facingMode: "user", deviceId: "front" }),
      addEventListener: vi.fn(),
    };
    const track = { mediaStreamTrack: mediaTrack, stop: vi.fn() };
    vi.mocked(createLocalVideoTrack).mockResolvedValue(track as never);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    const room = {
      localParticipant: { identity: "self", publishTrack: vi.fn(), unpublishTrack: vi.fn() },
      remoteParticipants: new Map(),
      switchActiveDevice: vi.fn(() => pendingSwitch),
    };
    const roomRef = { current: room as unknown as Room | null };
    const { result } = renderHook(() => useCamera({ roomRef, deviceCount: 2 }));
    await act(async () => result.current.toggle());
    expect(result.current.cameraOn).toBe(true);
    let pending: Promise<void>;
    act(() => {
      pending = result.current.switchCamera("back");
    });
    act(() => {
      result.current.resetState();
      roomRef.current = null;
    });
    await act(async () => {
      resolveSwitch(true);
      await pending;
    });
    expect(result.current.cameraOn).toBe(false);
    expect(result.current.activeDeviceId).toBeNull();
    expect(track.stop).toHaveBeenCalledTimes(2);
  });
});
