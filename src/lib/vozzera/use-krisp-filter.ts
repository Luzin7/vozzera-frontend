import { useCallback, useRef, useState } from "react";

import type { LocalAudioTrack, Room } from "livekit-client";
import { readNoiseFilter, writeNoiseFilter } from "./voice";
import { NOISE_FILTER_FAILED_MESSAGE } from "./voice-errors";

type KrispNoiseFilterProcessor = import("@livekit/krisp-noise-filter").KrispNoiseFilterProcessor;
type AudioTrackProcessor = import("livekit-client").TrackProcessor<
  import("livekit-client").Track.Kind.Audio,
  import("livekit-client").AudioProcessorOptions
>;

async function applyKrispToggle(
  processor: KrispNoiseFilterProcessor,
  enabled: boolean,
): Promise<boolean> {
  try {
    await processor.setEnabled(enabled);
    return true;
  } catch {
    return false;
  }
}

async function startKrispOnTrack(
  track: LocalAudioTrack,
  processor: KrispNoiseFilterProcessor,
): Promise<boolean> {
  try {
    await track.setProcessor(processor as AudioTrackProcessor);
    await processor.setEnabled(true);
    return true;
  } catch {
    await track.stopProcessor().catch(() => undefined);
    return false;
  }
}

type RoomRef = { readonly current: Room | null };
type NoiseFilterErrorHandler = (message: string) => void;

export type KrispFilterResult = {
  krispSupported: boolean | null;
  noiseFilter: boolean;
  micProcessorRevision: number;
  ensureKrispLoaded: () => Promise<boolean>;
  createKrispProcessor: () => Promise<KrispNoiseFilterProcessor | null>;
  attachKrispNoiseFilter: (
    track: LocalAudioTrack,
    onError: NoiseFilterErrorHandler,
  ) => Promise<void>;
  applyInitialProcessor: (
    track: LocalAudioTrack,
    processor: KrispNoiseFilterProcessor,
  ) => Promise<boolean>;
  setNoiseFilter: (
    enabled: boolean,
    roomRef: RoomRef,
    onError: NoiseFilterErrorHandler,
  ) => Promise<void>;
  resetState: () => void;
};

export function useKrispFilter(): KrispFilterResult {
  const [krispSupported, setKrispSupported] = useState<boolean | null>(null);
  const [noiseFilterEnabled, setNoiseFilterEnabled] = useState(() => {
    if (typeof localStorage === "undefined") return true;
    return readNoiseFilter(localStorage);
  });
  const [micProcessorRevision, setMicProcessorRevision] = useState(0);

  const krispProcessorRef = useRef<KrispNoiseFilterProcessor | null>(null);
  const krispTrackRef = useRef<LocalAudioTrack | null>(null);
  const krispLoadPromiseRef = useRef<Promise<boolean> | null>(null);
  const noiseFilterRef = useRef(noiseFilterEnabled);

  noiseFilterRef.current = noiseFilterEnabled;

  const showNoiseFilter = useCallback((enabled: boolean) => {
    noiseFilterRef.current = enabled;
    setNoiseFilterEnabled(enabled);
  }, []);

  const ensureKrispLoaded = useCallback(() => {
    if (krispLoadPromiseRef.current !== null) return krispLoadPromiseRef.current;

    krispLoadPromiseRef.current = import("@livekit/krisp-noise-filter")
      .then(({ isKrispNoiseFilterSupported }) => {
        const supported = isKrispNoiseFilterSupported();
        setKrispSupported(supported);
        return supported;
      })
      .catch(() => {
        setKrispSupported(false);
        return false;
      });

    return krispLoadPromiseRef.current;
  }, []);

  const createKrispProcessor = useCallback(async () => {
    if (!noiseFilterRef.current) return null;

    const supported = await ensureKrispLoaded();
    if (!supported) return null;

    try {
      const { KrispNoiseFilter } = await import("@livekit/krisp-noise-filter");
      return KrispNoiseFilter();
    } catch {
      return null;
    }
  }, [ensureKrispLoaded]);

  const applyInitialProcessor = useCallback(
    async (track: LocalAudioTrack, processor: KrispNoiseFilterProcessor) => {
      const started = await startKrispOnTrack(track, processor);
      if (!started) {
        showNoiseFilter(false);
        return false;
      }

      krispProcessorRef.current = processor;
      krispTrackRef.current = track;
      setMicProcessorRevision((revision) => revision + 1);
      return true;
    },
    [showNoiseFilter],
  );

  const enableKrispOnTrack = useCallback(
    async (track: LocalAudioTrack) => {
      if (krispProcessorRef.current) return applyKrispToggle(krispProcessorRef.current, true);

      const processor = await createKrispProcessor();
      if (!processor) return false;
      return applyInitialProcessor(track, processor);
    },
    [applyInitialProcessor, createKrispProcessor],
  );

  const attachKrispNoiseFilter = useCallback(
    async (track: LocalAudioTrack, onError: NoiseFilterErrorHandler) => {
      if (krispTrackRef.current && krispTrackRef.current !== track) {
        await krispTrackRef.current.stopProcessor().catch(() => undefined);
        krispProcessorRef.current = null;
        krispTrackRef.current = null;
      }

      if (!noiseFilterRef.current) return;

      const supported = await ensureKrispLoaded();
      if (!supported) return;

      const applied = await enableKrispOnTrack(track);
      if (applied) return;

      showNoiseFilter(false);
      onError(NOISE_FILTER_FAILED_MESSAGE);
    },
    [enableKrispOnTrack, ensureKrispLoaded, showNoiseFilter],
  );

  const setNoiseFilter = useCallback(
    async (enabled: boolean, roomRef: RoomRef, onError: NoiseFilterErrorHandler) => {
      writeNoiseFilter(typeof localStorage === "undefined" ? null : localStorage, enabled);
      showNoiseFilter(enabled);

      const track = roomRef.current?.localParticipant.getTrackPublication(
        "microphone" as import("livekit-client").Track.Source,
      )?.track as LocalAudioTrack | undefined;
      const processor = krispProcessorRef.current;
      if (processor && krispTrackRef.current === track) {
        const applied = await applyKrispToggle(processor, enabled);
        setMicProcessorRevision((revision) => revision + 1);
        if (applied) return;
        showNoiseFilter(!enabled);
        onError(NOISE_FILTER_FAILED_MESSAGE);
        return;
      }

      if (!enabled) return;
      if (!track) return;
      await attachKrispNoiseFilter(track, onError);
    },
    [attachKrispNoiseFilter, showNoiseFilter],
  );

  const resetState = useCallback(() => {
    krispProcessorRef.current = null;
    krispTrackRef.current = null;
  }, []);

  return {
    krispSupported,
    noiseFilter: noiseFilterEnabled,
    micProcessorRevision,
    ensureKrispLoaded,
    createKrispProcessor,
    attachKrispNoiseFilter,
    applyInitialProcessor,
    setNoiseFilter,
    resetState,
  };
}
