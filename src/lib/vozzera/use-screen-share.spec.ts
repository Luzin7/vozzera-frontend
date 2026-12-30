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

type RoomFixtureOptions = {
  audioRestrictOwnAudio?: boolean | undefined;
  includeAudio?: boolean | undefined;
  displaySurface?: string | undefined;
};

type ShareSetupOptions = RoomFixtureOptions & {
  supportedRestrictOwnAudio?: boolean | undefined;
};

function makeRoom({
  audioRestrictOwnAudio,
  includeAudio = true,
  displaySurface = "monitor",
}: RoomFixtureOptions = {}) {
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

async function startScreenShare(
  result: { current: ReturnType<typeof useScreenShare> },
  room: Room,
) {
  await act(async () => {
    await result.current.setScreenShare(room, true, "video");
  });
}

async function renderStartedShare({
  supportedRestrictOwnAudio = false,
  ...roomOptions
}: ShareSetupOptions = {}) {
  stubSupportedConstraints(supportedRestrictOwnAudio);
  const room = makeRoom(roomOptions);
  const hook = renderHook(() => useScreenShare());
  await startScreenShare(hook.result, room);
  return { ...hook, room };
}

function unpublishTrack(
  result: { current: ReturnType<typeof useScreenShare> },
  source: Track.Source,
) {
  act(() => {
    result.current.onLocalTrackUnpublished({ source } as LocalTrackPublication);
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("useScreenShare echo warning", () => {
  it("sets the echo warning when restrictOwnAudio is not applied on the captured audio track", async () => {
    const { result } = await renderStartedShare({
      supportedRestrictOwnAudio: true,
      audioRestrictOwnAudio: false,
    });

    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);
  });

  it("clears the echo warning when restrictOwnAudio is applied", async () => {
    const { result } = await renderStartedShare({
      supportedRestrictOwnAudio: true,
      audioRestrictOwnAudio: true,
    });

    expect(result.current.echoWarning).toBeNull();
  });

  it("clears the echo warning when stopping, unpublishing, or resetting", async () => {
    const { result, room } = await renderStartedShare();
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    await act(async () => {
      await result.current.setScreenShare(room, false);
    });
    expect(result.current.echoWarning).toBeNull();

    await startScreenShare(result, room);
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    unpublishTrack(result, Track.Source.ScreenShare);
    expect(result.current.echoWarning).toBeNull();

    await startScreenShare(result, room);
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);

    act(() => {
      result.current.resetState();
    });
    expect(result.current.echoWarning).toBeNull();
  });

  it("clears the echo warning without stopping video share when screen share audio is unpublished", async () => {
    const { result } = await renderStartedShare();
    expect(result.current.echoWarning).toBe(SCREEN_SHARE_ECHO_ACTIVE_WARNING);
    expect(result.current.screenShareEnabled).toBe(true);
    expect(result.current.localPreview).not.toBeNull();

    unpublishTrack(result, Track.Source.ScreenShareAudio);
    expect(result.current.echoWarning).toBeNull();
    expect(result.current.screenShareEnabled).toBe(true);
    expect(result.current.localPreview).not.toBeNull();
  });

  it("keeps the warning silent when no audio track is captured or a browser tab is shared", async () => {
    const { result } = await renderStartedShare({ includeAudio: false });
    expect(result.current.echoWarning).toBeNull();

    await startScreenShare(result, makeRoom({ includeAudio: true, displaySurface: "browser" }));
    expect(result.current.echoWarning).toBeNull();
  });
});
