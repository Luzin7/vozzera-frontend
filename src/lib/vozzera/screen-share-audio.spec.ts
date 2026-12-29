import { describe, expect, it } from "vitest";

import {
  isRestrictOwnAudioApplied,
  isRestrictOwnAudioSupported,
  SCREEN_SHARE_ECHO_ACTIVE_WARNING,
  SCREEN_SHARE_ECHO_DIALOG_WARNING,
  shouldShowScreenShareEchoWarning,
} from "@/lib/vozzera/screen-share-audio";

function makeMediaDevices(restrictOwnAudio?: boolean) {
  return {
    getSupportedConstraints: () => ({ restrictOwnAudio }),
  };
}

function makeAudioTrack(restrictOwnAudio?: boolean) {
  return {
    getSettings: () => ({ restrictOwnAudio }),
  };
}

function makeVideoTrack(displaySurface?: string) {
  return {
    getSettings: () => (displaySurface === undefined ? {} : { displaySurface }),
  };
}

describe("isRestrictOwnAudioSupported", () => {
  it("returns false when mediaDevices is missing or lacks getSupportedConstraints", () => {
    expect(isRestrictOwnAudioSupported(undefined)).toBe(false);
    expect(isRestrictOwnAudioSupported(null)).toBe(false);
    expect(isRestrictOwnAudioSupported({})).toBe(false);
  });

  it("returns true only when restrictOwnAudio is explicitly supported", () => {
    expect(isRestrictOwnAudioSupported(makeMediaDevices(false))).toBe(false);
    expect(isRestrictOwnAudioSupported(makeMediaDevices(undefined))).toBe(false);
    expect(isRestrictOwnAudioSupported(makeMediaDevices(true))).toBe(true);
  });
});

describe("isRestrictOwnAudioApplied", () => {
  it("returns false when audio track is missing or lacks getSettings", () => {
    expect(isRestrictOwnAudioApplied(undefined)).toBe(false);
    expect(isRestrictOwnAudioApplied(null)).toBe(false);
    expect(isRestrictOwnAudioApplied({})).toBe(false);
  });

  it("returns true only when audio track settings confirm restrictOwnAudio", () => {
    expect(isRestrictOwnAudioApplied(makeAudioTrack(false))).toBe(false);
    expect(isRestrictOwnAudioApplied(makeAudioTrack(undefined))).toBe(false);
    expect(isRestrictOwnAudioApplied(makeAudioTrack(true))).toBe(true);
  });
});

describe("shouldShowScreenShareEchoWarning", () => {
  it("stays silent when no screen share audio track was captured", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(false),
        audioTrack: undefined,
      }),
    ).toBe(false);
  });

  it("stays silent when sharing a single browser tab", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(false),
        audioTrack: makeAudioTrack(false),
        videoTrack: makeVideoTrack("browser"),
      }),
    ).toBe(false);
  });

  it("stays silent when browser confirms restrictOwnAudio is applied", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(true),
        audioTrack: makeAudioTrack(true),
        videoTrack: makeVideoTrack("monitor"),
      }),
    ).toBe(false);
  });

  it("stays silent when audio track confirms restrictOwnAudio even if support flag is missing", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(false),
        audioTrack: makeAudioTrack(true),
        videoTrack: makeVideoTrack("monitor"),
      }),
    ).toBe(false);
  });

  it("warns when restrictOwnAudio is not supported", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(false),
        audioTrack: makeAudioTrack(undefined),
        videoTrack: makeVideoTrack("monitor"),
      }),
    ).toBe(true);
  });

  it("warns when supported in navigator but not applied on the captured track", () => {
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(true),
        audioTrack: makeAudioTrack(false),
        videoTrack: makeVideoTrack("monitor"),
      }),
    ).toBe(true);
    expect(
      shouldShowScreenShareEchoWarning({
        mediaDevices: makeMediaDevices(true),
        audioTrack: makeAudioTrack(undefined),
        videoTrack: makeVideoTrack("window"),
      }),
    ).toBe(true);
  });

  it("keeps warning copy plain in pt-BR without technical jargon", () => {
    for (const copy of [SCREEN_SHARE_ECHO_DIALOG_WARNING, SCREEN_SHARE_ECHO_ACTIVE_WARNING]) {
      expect(copy.toLowerCase()).toContain("eco");
      expect(copy.toLowerCase()).toContain("aba");
      expect(copy).not.toMatch(/restrictOwnAudio|chromium|linux|firefox|safari|—|–/i);
    }
  });
});
