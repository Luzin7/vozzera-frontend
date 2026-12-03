import { VideoPresets } from "livekit-client";
import type { TrackPublishOptions } from "livekit-client";

import { CameraDeviceSwitchFailedError, type CameraErrorKind } from "@/lib/vozzera/camera-errors";

export const DESKTOP_CAMERA_CAP = 6;
export const MOBILE_CAMERA_CAP = 3;

export const CAMERA_PUBLISH_OPTIONS: TrackPublishOptions = {
  videoCodec: "vp8",
  simulcast: true,
  videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
  videoEncoding: { maxBitrate: 800_000, maxFramerate: 30 },
};

export type CameraParticipant = {
  identity: string;
  isLocal: boolean;
  cameraOn: boolean;
};

export type CameraSubscriptionDecision = {
  identity: string;
  enabled: boolean;
};

export type CameraStageSelection = {
  identity: string | null;
  cameraOn: boolean;
};

export type CameraStageContext = {
  pinned: boolean;
  speakingIdentity: string | null;
};

export type CameraFacingMode = "user" | "environment";

export type CameraCaptureContext = {
  targetOn: boolean;
  revision: number;
  currentRevision: number;
  roomMatches: boolean;
};

export type CameraDevice = {
  deviceId: string;
  label: string;
};

export function videoInputDevices(
  devices: readonly Pick<MediaDeviceInfo, "deviceId" | "kind" | "label">[],
): CameraDevice[] {
  return devices
    .filter((device) => device.kind === "videoinput")
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Câmera ${index + 1}`,
    }));
}

export function nextCameraDeviceId(
  devices: readonly CameraDevice[],
  activeDeviceId: string | null,
): string | null {
  if (devices.length < 2) return null;
  const activeIndex = devices.findIndex((device) => device.deviceId === activeDeviceId);
  return devices[(activeIndex + 1) % devices.length]?.deviceId ?? null;
}

export function nextCameraFacingMode(facingMode: CameraFacingMode): CameraFacingMode {
  return facingMode === "user" ? "environment" : "user";
}

export function cameraCaptureIsCurrent(context: CameraCaptureContext): boolean {
  return context.targetOn && context.revision === context.currentRevision && context.roomMatches;
}

export function shouldRenderCameraGrid(spotlightIdentity: string | null): boolean {
  return spotlightIdentity === null;
}

export function cameraVideoTriggerId(identity: string): string {
  return `camera-video-${encodeURIComponent(identity)}`;
}

export async function switchCameraDevice(
  room: { switchActiveDevice: (kind: MediaDeviceKind, deviceId: string) => Promise<boolean> },
  deviceId: string,
): Promise<void> {
  const switched = await room.switchActiveDevice("videoinput", deviceId);
  if (!switched) throw new CameraDeviceSwitchFailedError();
}

export function canPublishCamera(
  mediaDevices: Pick<MediaDevices, "getUserMedia"> | undefined,
): boolean {
  return typeof mediaDevices?.getUserMedia === "function";
}

export function cameraErrorFrom(error: unknown): CameraErrorKind {
  if (error instanceof TypeError) return "unsupported";
  if (!(error instanceof DOMException)) return "publish-failed";
  if (error.name === "NotAllowedError" || error.name === "SecurityError") return "denied";
  if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") return "no-device";
  if (error.name === "NotReadableError" || error.name === "TrackStartError") return "busy";
  return "publish-failed";
}

export function visibleCameraIdentities(
  participants: readonly CameraParticipant[],
  cap: number,
): string[] {
  if (cap <= 0) return [];
  return participants
    .filter((participant) => participant.cameraOn && !participant.isLocal)
    .slice(0, cap)
    .map((participant) => participant.identity);
}

export function cameraSubscriptionDecisions(
  participants: readonly CameraParticipant[],
  cap: number,
  preferredIdentity: string | null = null,
): CameraSubscriptionDecision[] {
  const preferred = participants.find(
    (participant) =>
      participant.identity === preferredIdentity && participant.cameraOn && !participant.isLocal,
  );
  const ordered = preferred
    ? [
        preferred,
        ...participants.filter((participant) => participant.identity !== preferred.identity),
      ]
    : participants;
  const visible = new Set(visibleCameraIdentities(ordered, cap));
  return participants
    .filter((participant) => !participant.isLocal)
    .map((participant) => ({
      identity: participant.identity,
      enabled: visible.has(participant.identity),
    }));
}

function preferredStageIdentity(
  participants: readonly CameraParticipant[],
  speakingIdentity: string | null,
): string | null {
  return (
    participants.find((participant) => participant.identity === speakingIdentity)?.identity ??
    participants.find((participant) => participant.isLocal && participant.cameraOn)?.identity ??
    participants.find((participant) => participant.cameraOn)?.identity ??
    participants.find((participant) => participant.isLocal)?.identity ??
    participants[0]?.identity ??
    null
  );
}

const DEFAULT_STAGE_CONTEXT: CameraStageContext = { pinned: false, speakingIdentity: null };

export function nextStageSelection(
  previous: CameraStageSelection,
  currentIdentity: string | null,
  participants: readonly CameraParticipant[],
  context: CameraStageContext = DEFAULT_STAGE_CONTEXT,
): string | null {
  const current = participants.find((participant) => participant.identity === currentIdentity);
  if (!current) return preferredStageIdentity(participants, context.speakingIdentity);
  if (context.pinned) return currentIdentity;

  const speaking = participants.find(
    (participant) => participant.identity === context.speakingIdentity,
  );
  if (speaking) return speaking.identity;

  const currentTurnedOff =
    previous.identity === currentIdentity && previous.cameraOn && !current.cameraOn;
  if (currentTurnedOff) return preferredStageIdentity(participants, null);

  const localAvatarHasRemoteVideo =
    current.isLocal &&
    !current.cameraOn &&
    participants.some((participant) => !participant.isLocal && participant.cameraOn);
  if (localAvatarHasRemoteVideo) return preferredStageIdentity(participants, null);

  return currentIdentity;
}

export function isMirroredPreview(
  source: "local" | "remote",
  facingMode: CameraFacingMode,
): boolean {
  return source === "local" && facingMode === "user";
}
