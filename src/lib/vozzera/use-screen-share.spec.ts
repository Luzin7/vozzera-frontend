// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { Track } from "livekit-client";
import type { LocalTrackPublication, Room } from "livekit-client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SCREEN_SHARE_ECHO_ACTIVE_WARNING } from "@/lib/vozzera/screen-share-audio";
import { useScreenShare } from "@/lib/vozzera/use-screen-share";

function stubSupportedConstraints(restrictOwnAudio?: boolean) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getSupportedConstraints: () => ({ restrictOwnAudio }),
    },
  });
}

function makeRoom({
  audioRestrictOwnAudio,
  includeAudio = true,
  displaySurface = "monitor",
}: {
  audioRestrictOwnAudio?: boolean | undefined;
  includeAudio?: boolean | undefined;
  displaySurface?: string | undefined;
}) {
  const videoTrack = {
    mediaStreamTrack: {
      applyConstraints: vi.fn().mockResolvedValue(undefined),
      getSettings: () => ({ displaySurface }),
      contentHint: "",
    },
  };
  const audioTrack = {
    mediaStreamTrack: {
      getSettings: () => ({ restrictOwnAudio: audioRestrictOwnAudio }),
    },
  };
  const videoPublication = {
    source: Track.Source.ScreenShare,
    videoTrack,
  };
  const audioPublication = includeAudio
    ? {
        source: Track.Source.ScreenShareAudio,
        audioTrack,
      }
    : undefined;
  const setScreenShareEnabled = vi.fn().mockResolvedValue(videoPublication);
  const getTrackPublication = vi.fn((source: Track.Source) => {
    if (source === Track.Source.ScreenShareAudio) return audioPublication;
    if (source === Track.Source.ScreenShare) return videoPublication;
    return undefined;
  });

  return {
    localParticipant: {
      identity: "user-1",
      name: "Ana",
      setScreenShareEnabled,
      getTrackPublication,
    },
  } as unknown as Room;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("useScreenShare echo warning", () => {
  it("sets the echo warning when restrictOwnAudio is not applied on the captured audio track", async () => {
    stubSupportedConstraints(true);
    const room = makeRoom({ audioRestrictOwnAudio: false, displaySurface: "monitor" });
    const { result } = renderHook(() => useScreenShare());

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });

    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);
  });

  it("clears the echo warning when restrictOwnAudio is applied", async () => {
    stubSupportedConstraints(true);
    const room = makeRoom({ audioRestrictOwnAudio: true, displaySurface: "monitor" });
    const { result } = renderHook(() => useScreenShare());

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });

    expect(result.current.echoWarning).toBeNull();
  });

  it("clears the echo warning when stopping, unpublishing, or resetting", async () => {
    stubSupportedConstraints(false);
    const room = makeRoom({ audioRestrictOwnAudio: undefined, displaySurface: "monitor" });
    const { result } = renderHook(() => useScreenShare());

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    await act(async () => {
      await result.current.setScreenShare(room, false);
    });
    expect(result.current.echoWarning).toBeNull();

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    act(() => {
      result.current.onLocalTrackUnpublished({
        source: Track.Source.ScreenShare,
      } as LocalTrackPublication);
    });
    expect(result.current.echoWarning).toBeNull();

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    act(() => {
      result.current.resetState();
    });
    expect(result.current.echoWarning).toBeNull();
  });

  it("clears the echo warning without stopping video share when screen share audio is unpublished", async () => {
    stubSupportedConstraints(false);
    const room = makeRoom({ audioRestrictOwnAudio: undefined, displaySurface: "monitor" });
    const { result } = renderHook(() => useScreenShare());

    await act(async () => {
      await result.current.setScreenShare(room, true, "video");
    });
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);
    expect(result.current.screenShareEnabled).toBe(true);
    expect(result.current.localPreview).not.toBeNull();

    act(() => {
      result.current.onLocalTrackUnpublished({
        source: Track.Source.ScreenShareAudio,
      } as LocalTrackPublication);
    });
    expect(result.current.echoWarning).toBeNull();
    expect(result.current.screenShareEnabled).toBe(true);
    expect(result.current.localPreview).not.toBeNull();
  });

  it("keeps the warning silent when no audio track is captured or a browser tab is shared", async () => {
    stubSupportedConstraints(false);
    const noAudioRoom = makeRoom({ includeAudio: false, displaySurface: "monitor" });
    const tabRoom = makeRoom({ includeAudio: true, displaySurface: "browser" });
    const { result } = renderHook(() => useScreenShare());

    await act(async () => {
      await result.current.setScreenShare(noAudioRoom, true, "video");
    });
    expect(result.current.echoWarning).toBeNull();

    await act(async () => {
      await result.current.setScreenShare(tabRoom, true, "video");
    });
    expect(result.current.echoWarning).toBeNull();
  });
});
