// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import type { LocalAudioTrack, Room } from "livekit-client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useKrispFilter } from "@/lib/vozzera/use-krisp-filter";

const NOISE_FILTER_FAILED = "Não consegui aplicar o filtro de ruído.";

const fakeKrisp = vi.hoisted(() => ({
  init: vi.fn(async () => undefined),
  setEnabled: vi.fn(async (_enabled: boolean) => undefined),
}));

vi.mock("@livekit/krisp-noise-filter", () => ({
  isKrispNoiseFilterSupported: () => true,
  KrispNoiseFilter: () => ({ init: fakeKrisp.init, setEnabled: fakeKrisp.setEnabled }),
}));

function makeTrack() {
  const setProcessor = vi.fn(async (processor: { init: () => Promise<void> }) => {
    await processor.init();
  });
  const track = { setProcessor, stopProcessor: async () => undefined };
  return { track: track as unknown as LocalAudioTrack, setProcessor };
}

function roomRefWith(track: LocalAudioTrack) {
  const room = { localParticipant: { getTrackPublication: () => ({ track }) } };
  return { current: room as unknown as Room };
}

function failModelLoadOnce() {
  fakeKrisp.init.mockRejectedValueOnce(new Error("krisp model download failed"));
}

function failToggleOnce() {
  fakeKrisp.setEnabled.mockRejectedValueOnce(new Error("krisp toggle failed"));
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
});

describe("useKrispFilter initial processor", () => {
  it("reports the filter as applied when the model loads", async () => {
    const { track } = makeTrack();
    const { result } = renderHook(() => useKrispFilter());
    const applied: boolean[] = [];

    await act(async () => {
      const processor = await result.current.createKrispProcessor();
      if (processor) applied.push(await result.current.applyInitialProcessor(track, processor));
    });

    expect(applied).toEqual([true]);
    expect(result.current.noiseFilter).toBe(true);
  });

  it("turns the setting off instead of throwing when the model fails to load", async () => {
    failModelLoadOnce();
    const { track } = makeTrack();
    const { result } = renderHook(() => useKrispFilter());
    const applied: boolean[] = [];

    await act(async () => {
      const processor = await result.current.createKrispProcessor();
      if (processor) applied.push(await result.current.applyInitialProcessor(track, processor));
    });

    expect(applied).toEqual([false]);
    expect(result.current.noiseFilter).toBe(false);
  });
});

describe("useKrispFilter attach on a live track", () => {
  it("reports the failure and turns the setting off when the model fails to load", async () => {
    failModelLoadOnce();
    const { track } = makeTrack();
    const onError = vi.fn();
    const { result } = renderHook(() => useKrispFilter());

    await act(async () => {
      await result.current.attachKrispNoiseFilter(track, onError);
    });

    expect(onError).toHaveBeenCalledWith(NOISE_FILTER_FAILED);
    expect(result.current.noiseFilter).toBe(false);
  });
});

describe("useKrispFilter settings toggle", () => {
  it("attaches the filter when it is turned on after starting off", async () => {
    localStorage.setItem("vozzera.noiseFilter", "off");
    const { track, setProcessor } = makeTrack();
    const onError = vi.fn();
    const { result } = renderHook(() => useKrispFilter());

    await act(async () => {
      await result.current.setNoiseFilter(true, roomRefWith(track), onError);
    });

    expect(setProcessor).toHaveBeenCalledTimes(1);
    expect(result.current.noiseFilter).toBe(true);
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports the failure and turns the setting off when turning it on fails to load the model", async () => {
    localStorage.setItem("vozzera.noiseFilter", "off");
    failModelLoadOnce();
    const { track } = makeTrack();
    const onError = vi.fn();
    const { result } = renderHook(() => useKrispFilter());

    await act(async () => {
      await result.current.setNoiseFilter(true, roomRefWith(track), onError);
    });

    expect(onError).toHaveBeenCalledWith(NOISE_FILTER_FAILED);
    expect(result.current.noiseFilter).toBe(false);
  });

  it("keeps the setting on when turning an attached filter off fails", async () => {
    const { track } = makeTrack();
    const onError = vi.fn();
    const { result } = renderHook(() => useKrispFilter());
    await act(async () => {
      await result.current.attachKrispNoiseFilter(track, onError);
    });
    failToggleOnce();

    await act(async () => {
      await result.current.setNoiseFilter(false, roomRefWith(track), onError);
    });

    expect(onError).toHaveBeenCalledWith(NOISE_FILTER_FAILED);
    expect(result.current.noiseFilter).toBe(true);
  });
});
