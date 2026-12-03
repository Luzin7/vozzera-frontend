import { describe, expect, it, vi } from "vitest";

import {
  CAMERA_PUBLISH_OPTIONS,
  cameraCaptureIsCurrent,
  cameraSubscriptionDecisions,
  cameraVideoTriggerId,
  cameraErrorFrom,
  canPublishCamera,
  isMirroredPreview,
  nextCameraDeviceId,
  nextCameraFacingMode,
  nextStageSelection,
  shouldRenderCameraGrid,
  switchCameraDevice,
  videoInputDevices,
  visibleCameraIdentities,
} from "@/lib/vozzera/camera";
import { CameraDeviceSwitchFailedError } from "@/lib/vozzera/camera-errors";

function domException(name: string): DOMException {
  return new DOMException("camera", name);
}

function participants(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    identity: `remote-${index}`,
    isLocal: false,
    cameraOn: true,
  }));
}

describe("canPublishCamera", () => {
  it("requires getUserMedia", () => {
    expect(canPublishCamera({ getUserMedia: async () => new MediaStream() })).toBe(true);
    expect(canPublishCamera(undefined)).toBe(false);
  });
});

describe("cameraErrorFrom", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "no-device"],
    ["DevicesNotFoundError", "no-device"],
    ["NotReadableError", "busy"],
    ["TrackStartError", "busy"],
  ] as const)("maps %s to %s", (name, kind) => {
    expect(cameraErrorFrom(domException(name))).toBe(kind);
  });

  it("treats unsupported calls as unknown support, never as denied", () => {
    expect(cameraErrorFrom(new TypeError("permissions.query is unavailable"))).toBe("unsupported");
  });

  it("falls back to publish failed", () => {
    expect(cameraErrorFrom(new Error("boom"))).toBe("publish-failed");
  });
});

describe("visibleCameraIdentities", () => {
  it("caps desktop and mobile subscriptions", () => {
    expect(visibleCameraIdentities(participants(20), 6)).toHaveLength(6);
    expect(visibleCameraIdentities(participants(20), 3)).toHaveLength(3);
  });

  it("never includes the local participant", () => {
    const all = [{ identity: "self", isLocal: true, cameraOn: true }, ...participants(20)];
    expect(visibleCameraIdentities(all, 6)).toEqual([
      "remote-0",
      "remote-1",
      "remote-2",
      "remote-3",
      "remote-4",
      "remote-5",
    ]);
  });

  it("never exceeds the cap", () => {
    expect(visibleCameraIdentities(participants(20), 6).length).toBeLessThanOrEqual(6);
    expect(visibleCameraIdentities(participants(20), 3).length).toBeLessThanOrEqual(3);
  });
});

describe("cameraSubscriptionDecisions", () => {
  it("enables only remote cameras within the cap", () => {
    expect(cameraSubscriptionDecisions(participants(8), 6)).toEqual([
      { identity: "remote-0", enabled: true },
      { identity: "remote-1", enabled: true },
      { identity: "remote-2", enabled: true },
      { identity: "remote-3", enabled: true },
      { identity: "remote-4", enabled: true },
      { identity: "remote-5", enabled: true },
      { identity: "remote-6", enabled: false },
      { identity: "remote-7", enabled: false },
    ]);
  });

  it("prioritizes the selected remote camera within the limit", () => {
    const decisions = cameraSubscriptionDecisions(participants(8), 3, "remote-7");
    expect(
      decisions.filter((decision) => decision.enabled).map((decision) => decision.identity),
    ).toEqual(["remote-0", "remote-1", "remote-7"]);
  });

  it("releases a slot when an earlier camera turns off", () => {
    const all = participants(8);
    all[0] = { ...all[0]!, cameraOn: false };

    expect(cameraSubscriptionDecisions(all, 6).at(-2)).toEqual({
      identity: "remote-6",
      enabled: true,
    });
  });
});

describe("nextStageSelection", () => {
  const stageParticipants = [
    { identity: "self", isLocal: true, cameraOn: false },
    { identity: "ana", isLocal: false, cameraOn: true },
    { identity: "bia", isLocal: false, cameraOn: false },
  ];

  it("keeps a valid explicit selection", () => {
    expect(nextStageSelection({ identity: "bia", cameraOn: false }, "bia", stageParticipants)).toBe(
      "bia",
    );
  });

  it("selects a remote camera instead of the local avatar", () => {
    expect(
      nextStageSelection({ identity: "self", cameraOn: false }, "self", stageParticipants),
    ).toBe("ana");
  });

  it("moves on when the selected camera turns off or leaves", () => {
    expect(
      nextStageSelection({ identity: "ana", cameraOn: true }, "ana", [
        stageParticipants[0]!,
        { ...stageParticipants[1]!, cameraOn: false },
        { ...stageParticipants[2]!, cameraOn: true },
      ]),
    ).toBe("bia");
    expect(
      nextStageSelection({ identity: "ana", cameraOn: true }, "ana", [stageParticipants[0]!]),
    ).toBe("self");
  });

  it("follows the active speaker while nobody is pinned", () => {
    expect(
      nextStageSelection({ identity: "self", cameraOn: false }, "self", stageParticipants, {
        pinned: false,
        speakingIdentity: "bia",
      }),
    ).toBe("bia");
  });

  it("keeps the participant explicitly pinned by the user", () => {
    expect(
      nextStageSelection({ identity: "self", cameraOn: false }, "self", stageParticipants, {
        pinned: true,
        speakingIdentity: "ana",
      }),
    ).toBe("self");
  });
});

describe("camera presentation", () => {
  it("mirrors only the local front camera", () => {
    expect(isMirroredPreview("local", "user")).toBe(true);
    expect(isMirroredPreview("local", "environment")).toBe(false);
    expect(isMirroredPreview("remote", "user")).toBe(false);
  });

  it("uses camera-specific publishing options", () => {
    expect(CAMERA_PUBLISH_OPTIONS).toMatchObject({
      videoCodec: "vp8",
      simulcast: true,
      videoEncoding: { maxBitrate: 800_000, maxFramerate: 30 },
    });
    expect(CAMERA_PUBLISH_OPTIONS.videoSimulcastLayers).toHaveLength(2);
  });
});

describe("camera devices", () => {
  const devices = [
    { kind: "audioinput", deviceId: "mic", label: "Microfone" },
    { kind: "videoinput", deviceId: "front", label: "Câmera frontal" },
    { kind: "videoinput", deviceId: "rear", label: "" },
  ] satisfies Pick<MediaDeviceInfo, "deviceId" | "kind" | "label">[];

  it("lists only cameras and provides a fallback label", () => {
    expect(videoInputDevices(devices)).toEqual([
      { deviceId: "front", label: "Câmera frontal" },
      { deviceId: "rear", label: "Câmera 2" },
    ]);
  });

  it("cycles through available cameras", () => {
    const cameras = videoInputDevices(devices);
    expect(nextCameraDeviceId(cameras, "front")).toBe("rear");
    expect(nextCameraDeviceId(cameras, "rear")).toBe("front");
    expect(nextCameraDeviceId(cameras, null)).toBe("front");
  });

  it("does not offer switching with fewer than two cameras", () => {
    expect(nextCameraDeviceId([], null)).toBeNull();
    expect(nextCameraDeviceId([{ deviceId: "front", label: "Frontal" }], "front")).toBeNull();
  });

  it("alternates the mobile facing mode without depending on enumerated devices", () => {
    expect(nextCameraFacingMode("user")).toBe("environment");
    expect(nextCameraFacingMode("environment")).toBe("user");
  });

  it("switches the active video input without republishing", async () => {
    const switchActiveDevice = vi.fn().mockResolvedValue(true);
    await switchCameraDevice({ switchActiveDevice }, "rear");
    expect(switchActiveDevice).toHaveBeenCalledWith("videoinput", "rear");
  });

  it("rejects a camera switch that LiveKit could not apply", async () => {
    const switchActiveDevice = vi.fn().mockResolvedValue(false);
    await expect(switchCameraDevice({ switchActiveDevice }, "rear")).rejects.toBeInstanceOf(
      CameraDeviceSwitchFailedError,
    );
  });
});

describe("camera capture lifecycle", () => {
  const currentCapture = {
    targetOn: true,
    revision: 3,
    currentRevision: 3,
    roomMatches: true,
  };

  it("accepts only the current room and camera intent", () => {
    expect(cameraCaptureIsCurrent(currentCapture)).toBe(true);
    expect(cameraCaptureIsCurrent({ ...currentCapture, targetOn: false })).toBe(false);
    expect(cameraCaptureIsCurrent({ ...currentCapture, currentRevision: 4 })).toBe(false);
    expect(cameraCaptureIsCurrent({ ...currentCapture, roomMatches: false })).toBe(false);
  });

  it("renders either the grid or the spotlight video surface", () => {
    expect(shouldRenderCameraGrid(null)).toBe(true);
    expect(shouldRenderCameraGrid("remote-1")).toBe(false);
  });

  it("provides a stable focus target after closing the spotlight", () => {
    expect(cameraVideoTriggerId("remote/1")).toBe("camera-video-remote%2F1");
  });
});
