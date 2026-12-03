import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Track, VideoPresets } from "livekit-client";
import type {
  LocalTrackPublication,
  LocalVideoTrack,
  Participant,
  RemoteTrackPublication,
  Room,
  TrackPublication,
} from "livekit-client";

import {
  CAMERA_PUBLISH_OPTIONS,
  DESKTOP_CAMERA_CAP,
  MOBILE_CAMERA_CAP,
  cameraCaptureIsCurrent,
  cameraSubscriptionDecisions,
  cameraErrorFrom,
  canPublishCamera,
  nextCameraFacingMode,
  switchCameraDevice,
  type CameraFacingMode,
} from "@/lib/vozzera/camera";
import type { CameraErrorKind } from "@/lib/vozzera/camera-errors";
import { clearCameraState, resetCameraStore, setCameraState } from "@/lib/vozzera/camera-store";

type RoomRef = { current: Room | null };

type UseCameraOptions = {
  roomRef: RoomRef;
  deviceCount: number | null;
};

type CameraOperation = "enable" | "disable" | null;
type CameraPageAction = "keep" | "inspect";

export function cameraOperationFor(targetOn: boolean, cameraOn: boolean): CameraOperation {
  if (targetOn === cameraOn) return null;
  return targetOn ? "enable" : "disable";
}

export function nextCameraTarget(targetOn: boolean): boolean {
  return !targetOn;
}

export function cameraPageAction(hidden: boolean): CameraPageAction {
  if (hidden) return "keep";
  return "inspect";
}

function cameraPublicationFor(participant: Participant): TrackPublication | undefined {
  return participant.getTrackPublication(Track.Source.Camera);
}

function currentFacingMode(track: LocalVideoTrack): CameraFacingMode {
  return track.mediaStreamTrack.getSettings().facingMode === "environment" ? "environment" : "user";
}

async function cameraPermissionDenied(): Promise<boolean> {
  if (!navigator.permissions?.query) return false;
  try {
    const status = await navigator.permissions.query({ name: "camera" as PermissionName });
    return status.state === "denied";
  } catch {
    return false;
  }
}

export function useCamera({ roomRef, deviceCount }: UseCameraOptions) {
  const [cameraOn, setCameraOn] = useState(false);
  const [error, setError] = useState<CameraErrorKind | null>(null);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("user");
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const trackRef = useRef<LocalVideoTrack | null>(null);
  const observedMediaTrackRef = useRef<MediaStreamTrack | null>(null);
  const targetOnRef = useRef(false);
  const captureRevisionRef = useRef(0);
  const transitionRef = useRef<Promise<void>>(Promise.resolve());
  const mobileRef = useRef(false);
  const preferredCameraRef = useRef<string | null>(null);

  const handleLocalTrackEnded = useCallback(
    (track: LocalVideoTrack, mediaTrack: MediaStreamTrack) => {
      if (!targetOnRef.current) return;
      if (trackRef.current !== track || track.mediaStreamTrack !== mediaTrack) return;
      targetOnRef.current = false;
      captureRevisionRef.current += 1;
      setError("publish-failed");
      const room = roomRef.current;
      if (room) void room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
      trackRef.current = null;
      observedMediaTrackRef.current = null;
      setCameraOn(false);
      const identity = room?.localParticipant.identity;
      if (identity) clearCameraState(identity);
    },
    [roomRef],
  );

  const syncLocalTrack = useCallback(
    (track: LocalVideoTrack | null) => {
      const room = roomRef.current;
      const identity = room?.localParticipant.identity;
      trackRef.current = track;
      const on = track !== null;
      setCameraOn(on);
      setActiveDeviceId(track?.mediaStreamTrack.getSettings().deviceId ?? null);
      if (!track) observedMediaTrackRef.current = null;
      if (!identity) return;
      if (!track) {
        clearCameraState(identity);
        return;
      }
      const mediaTrack = track.mediaStreamTrack;
      if (observedMediaTrackRef.current !== mediaTrack) {
        observedMediaTrackRef.current = mediaTrack;
        mediaTrack.addEventListener("ended", () => handleLocalTrackEnded(track, mediaTrack), {
          once: true,
        });
      }
      const nextFacingMode = currentFacingMode(track);
      setFacingMode(nextFacingMode);
      setCameraState(identity, {
        on: true,
        muted: false,
        isLocal: true,
        facingMode: nextFacingMode,
        track,
      });
    },
    [handleLocalTrackEnded, roomRef],
  );

  const applySubscriptionCap = useCallback((room: Room) => {
    const remoteParticipants = [...room.remoteParticipants.values()];
    const cap = mobileRef.current ? MOBILE_CAMERA_CAP : DESKTOP_CAMERA_CAP;
    const subscriptionDecisions = new Map(
      cameraSubscriptionDecisions(
        remoteParticipants.map((participant) => {
          const publication = cameraPublicationFor(participant);
          return {
            identity: participant.identity,
            isLocal: false,
            cameraOn: publication !== undefined && !publication.isMuted,
          };
        }),
        cap,
        preferredCameraRef.current,
      ).map(({ identity, enabled }) => [identity, enabled] as const),
    );

    for (const participant of remoteParticipants) {
      const publication = cameraPublicationFor(participant) as RemoteTrackPublication | undefined;
      if (!publication) {
        clearCameraState(participant.identity);
        continue;
      }
      const enabled = subscriptionDecisions.get(participant.identity) === true;
      publication.setEnabled(enabled);
      const track = enabled && !publication.isMuted ? (publication.videoTrack ?? null) : null;
      setCameraState(participant.identity, {
        on: track !== null,
        muted: publication.isMuted,
        isLocal: false,
        facingMode: "user",
        track,
      });
    }
  }, []);

  const prioritizeCamera = useCallback(
    (identity: string | null) => {
      if (preferredCameraRef.current === identity) return;
      preferredCameraRef.current = identity;
      const room = roomRef.current;
      if (room) applySubscriptionCap(room);
    },
    [applySubscriptionCap, roomRef],
  );

  const enableOnce = useCallback(async () => {
    const room = roomRef.current;
    if (!room) {
      targetOnRef.current = false;
      return;
    }
    const revision = captureRevisionRef.current;
    const captureIsCurrent = () =>
      cameraCaptureIsCurrent({
        targetOn: targetOnRef.current,
        revision,
        currentRevision: captureRevisionRef.current,
        roomMatches: roomRef.current === room,
      });
    if (deviceCount === 0) {
      setError("no-device");
      targetOnRef.current = false;
      return;
    }
    if (!canPublishCamera(navigator.mediaDevices)) {
      setError("unsupported");
      targetOnRef.current = false;
      return;
    }
    const permissionDenied = await cameraPermissionDenied();
    if (!captureIsCurrent()) return;
    if (permissionDenied) {
      setError("denied");
      targetOnRef.current = false;
      return;
    }

    let track: LocalVideoTrack;
    try {
      const { createLocalVideoTrack } = await import("livekit-client");
      if (!captureIsCurrent()) return;
      track = await createLocalVideoTrack({ resolution: VideoPresets.h720, facingMode });
    } catch (captureError) {
      if (!captureIsCurrent()) return;
      setError(cameraErrorFrom(captureError));
      targetOnRef.current = false;
      return;
    }
    if (!captureIsCurrent()) {
      track.stop();
      return;
    }

    try {
      await room.localParticipant.publishTrack(track, CAMERA_PUBLISH_OPTIONS);
    } catch {
      track.stop();
      if (!captureIsCurrent()) return;
      setError("publish-failed");
      targetOnRef.current = false;
      return;
    }
    if (!captureIsCurrent()) {
      await room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
      track.stop();
      return;
    }

    setError(null);
    syncLocalTrack(track);
  }, [deviceCount, facingMode, roomRef, syncLocalTrack]);

  const disableOnce = useCallback(async () => {
    const room = roomRef.current;
    const track = trackRef.current;
    if (!track) {
      syncLocalTrack(null);
      return;
    }
    if (room) await room.localParticipant.unpublishTrack(track, true).catch(() => undefined);
    track.stop();
    syncLocalTrack(null);
  }, [roomRef, syncLocalTrack]);

  const reconcile = useCallback(async () => {
    while (true) {
      const operation = cameraOperationFor(targetOnRef.current, trackRef.current !== null);
      if (operation === null) return;
      if (operation === "enable") await enableOnce();
      if (operation === "disable") await disableOnce();
    }
  }, [disableOnce, enableOnce]);

  const queueReconcile = useCallback(() => {
    transitionRef.current = transitionRef.current.then(reconcile, reconcile);
    return transitionRef.current;
  }, [reconcile]);

  const disable = useCallback(() => {
    targetOnRef.current = false;
    captureRevisionRef.current += 1;
    return queueReconcile();
  }, [queueReconcile]);

  const toggle = useCallback(() => {
    targetOnRef.current = nextCameraTarget(targetOnRef.current);
    captureRevisionRef.current += 1;
    return queueReconcile();
  }, [queueReconcile]);

  const switchCamera = useCallback(
    async (deviceId: string) => {
      const room = roomRef.current;
      const track = trackRef.current;
      if (!room || !track) return;
      try {
        await switchCameraDevice(room, deviceId);
        if (roomRef.current !== room || trackRef.current !== track || !targetOnRef.current) {
          track.stop();
          return;
        }
        syncLocalTrack(track);
        setActiveDeviceId(deviceId);
        setError(null);
      } catch {
        if (roomRef.current !== room || trackRef.current !== track || !targetOnRef.current) return;
        setError("publish-failed");
      }
    },
    [roomRef, syncLocalTrack],
  );

  const switchFacingMode = useCallback(async () => {
    const track = trackRef.current;
    if (!track) return;
    const nextFacingMode = nextCameraFacingMode(currentFacingMode(track));
    try {
      await track.restartTrack({ facingMode: nextFacingMode, resolution: VideoPresets.h720 });
      if (trackRef.current !== track || !targetOnRef.current) {
        track.stop();
        return;
      }
      setFacingMode(nextFacingMode);
      syncLocalTrack(track);
      setError(null);
    } catch {
      if (trackRef.current !== track) return;
      setError("publish-failed");
    }
  }, [syncLocalTrack]);

  const onTrackSubscribed = useCallback(
    (room: Room, track: import("livekit-client").Track) => {
      if (track.source !== Track.Source.Camera) return false;
      applySubscriptionCap(room);
      return true;
    },
    [applySubscriptionCap],
  );

  const onTrackUnsubscribed = useCallback(
    (track: import("livekit-client").Track, participant: Participant) => {
      if (track.source !== Track.Source.Camera) return false;
      track.detach();
      clearCameraState(participant.identity);
      return true;
    },
    [],
  );

  const onPublicationChanged = useCallback(
    (room: Room, publication: TrackPublication, participant: Participant) => {
      if (publication.source !== Track.Source.Camera) return false;
      if (participant.isLocal) {
        const localTrack = publication.videoTrack as LocalVideoTrack | undefined;
        if (publication.isMuted) {
          trackRef.current = localTrack ?? trackRef.current;
          setCameraOn(false);
          setCameraState(participant.identity, {
            on: false,
            muted: true,
            isLocal: true,
            facingMode,
            track: localTrack ?? trackRef.current,
          });
          return true;
        }
        syncLocalTrack(localTrack ?? null);
        return true;
      }
      applySubscriptionCap(room);
      return true;
    },
    [applySubscriptionCap, facingMode, syncLocalTrack],
  );

  const onLocalTrackPublished = useCallback(
    (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera) return false;
      syncLocalTrack((publication.videoTrack as LocalVideoTrack | undefined) ?? null);
      return true;
    },
    [syncLocalTrack],
  );

  const onLocalTrackUnpublished = useCallback(
    (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera) return false;
      targetOnRef.current = false;
      captureRevisionRef.current += 1;
      syncLocalTrack(null);
      return true;
    },
    [syncLocalTrack],
  );

  const removeParticipant = useCallback((identity: string) => clearCameraState(identity), []);

  const resetState = useCallback(() => {
    targetOnRef.current = false;
    captureRevisionRef.current += 1;
    trackRef.current?.stop();
    trackRef.current = null;
    observedMediaTrackRef.current = null;
    setCameraOn(false);
    setError(null);
    setFacingMode("user");
    setActiveDeviceId(null);
    preferredCameraRef.current = null;
    resetCameraStore();
  }, []);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      const room = roomRef.current;
      if (room) applySubscriptionCap(room);
      return;
    }
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const applyFormFactor = () => {
      mobileRef.current = mediaQuery.matches;
      const room = roomRef.current;
      if (room) applySubscriptionCap(room);
    };
    applyFormFactor();
    mediaQuery.addEventListener("change", applyFormFactor);
    return () => mediaQuery.removeEventListener("change", applyFormFactor);
  }, [applySubscriptionCap, roomRef]);

  useEffect(() => {
    if (deviceCount === null) return;
    if (deviceCount > 0) {
      setError((current) => (current === "no-device" ? null : current));
      return;
    }
    setError("no-device");
    if (trackRef.current) void disable();
  }, [deviceCount, disable]);

  useEffect(() => {
    const onVisibilityChange = () => {
      const action = cameraPageAction(document.hidden);
      if (action === "keep") return;
      const track = trackRef.current;
      if (!track || track.mediaStreamTrack.readyState !== "ended") return;
      handleLocalTrackEnded(track, track.mediaStreamTrack);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [handleLocalTrackEnded]);

  return useMemo(
    () => ({
      cameraOn,
      error,
      activeDeviceId,
      toggle,
      switchCamera,
      switchFacingMode,
      applySubscriptionCap,
      prioritizeCamera,
      onTrackSubscribed,
      onTrackUnsubscribed,
      onPublicationChanged,
      onLocalTrackPublished,
      onLocalTrackUnpublished,
      removeParticipant,
      resetState,
    }),
    [
      activeDeviceId,
      applySubscriptionCap,
      cameraOn,
      error,
      onLocalTrackPublished,
      onLocalTrackUnpublished,
      onPublicationChanged,
      prioritizeCamera,
      onTrackSubscribed,
      onTrackUnsubscribed,
      removeParticipant,
      resetState,
      switchCamera,
      switchFacingMode,
      toggle,
    ],
  );
}
