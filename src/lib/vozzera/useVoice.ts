import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ConnectionQuality, Track } from "livekit-client";
import { api } from "./api";
import { isSessionRejected } from "@/lib/vozzera/session";
import {
  callParticipantFrom,
  omitIdentity,
  reuseCallParticipants,
  setIdentityValue,
} from "./call-participants";
import type { CallParticipant } from "./call-participants";
import { useParticipantVolume } from "./use-participant-volume";
import type { ScreenShareAudioSource } from "./use-participant-volume";
import { useLiveShareWatch } from "./use-live-share-watch";
import type { LiveShareWatchResult } from "./use-live-share-watch";
import { useScreenShare } from "./use-screen-share";
import type { ScreenShare as ScreenShareType } from "./use-screen-share";
import { useScreenShareHealth } from "./use-screen-share-health";
import {
  MicrophoneUnavailableError,
  NOISE_FILTER_SKIPPED_ON_JOIN_MESSAGE,
  microphoneToggleErrorMessageFor,
  voiceDisconnectMessageFor,
  roomJoinFailureFor,
  voiceJoinErrorMessageFor,
} from "./voice-errors";
import type { RoomJoinFailure } from "./voice-errors";
import { disconnectRouteFor } from "./away";
import type { ExitNoticeReason } from "./away";
import type { AwayReason } from "./away-intent";
import { useKrispFilter } from "./use-krisp-filter";
import { useSpeakingDetection } from "./use-speaking-detection";
import { getVoicePreferences } from "./voice-preferences";
import type { VoiceLeave, VoiceTokenResponse } from "./types";
import {
  applyMicDeviceChoice,
  applyVolumeWithElementMuted,
  audioCaptureOptions,
  audioInputDevices,
  DEAFEN_DATA_TOPIC,
  deafenStateFromPayload,
  flagStatePayload,
  initialMicEnabled,
  localSpoke,
  micEnabledToRestore,
  microphoneEnabledAfterDeafenEnd,
  microphonePublishOptions,
  PUSH_TO_TALK_DATA_TOPIC,
  pushToTalkStateFromPayload,
  readMicDeviceId,
  remoteSpeakerIdentities,
  readPushToTalkBinding,
  readPushToTalkEnabled,
  roomAudioCaptureDefaults,
  screenShareAdaptiveStreamSettings,
  shouldHandlePushToTalk,
  visibleMutedParticipants,
  writePushToTalkBinding,
  writePushToTalkEnabled,
} from "./voice";
import type { MicDevice, ScreenShareIntent } from "./voice";
import { screenShareErrorMessageFor } from "./screen-share-errors";
import { canNotify, initialNotificationsEnabled, showLocalNotification } from "./notifications";
import {
  createIdlePermissionGate,
  isIdleDetectionSupported,
  requestIdleDetectionPermission,
  startIdleDetection,
  stopIdleDetection,
} from "./idle-detection";
import type { IdlePermissionGate } from "./idle-detection";
import { playVoiceActionSound, primeVoiceSounds } from "./voice-sounds";
import { cameraErrorMessageFor } from "@/lib/vozzera/camera-errors";
import { videoInputDevices, type CameraDevice } from "@/lib/vozzera/camera";
import { useCamera } from "@/lib/vozzera/use-camera";
import { announceShareViewer, SHARE_VIEWER_TOPIC, updateShareViewers } from "./share-viewers";

export type VoiceStatus = "idle" | "connecting" | "connected" | "away";

type SessionSnapshot = {
  roomId: string;
  micEnabled: boolean;
  deafen: boolean;
  hardMuted: boolean;
  listenOnly: boolean;
};

export type AwayInfo = SessionSnapshot & { reason: AwayReason };

export type ExitNotice = SessionSnapshot & { reason: ExitNoticeReason };

export type ConnectOptions = {
  micEnabled?: boolean;
  deafen?: boolean;
  hardMuted?: boolean;
  listenOnly?: boolean;
};

type UseVoiceOptions = {
  onReturned?: () => void;
  sendVoiceLeave?: (leave: VoiceLeave) => void;
};

export type ConnectionState = "connected" | "reconnecting";

type InitialMicProcessor = Awaited<
  ReturnType<ReturnType<typeof useKrispFilter>["createKrispProcessor"]>
>;

type LiveKitRoom = import("livekit-client").Room;
type LocalAudioTrack = import("livekit-client").LocalAudioTrack;
type TrackSource = import("livekit-client").Track.Source;

type MicTrackPreparation = {
  room: LiveKitRoom;
  audioContext: AudioContext;
  processor: InitialMicProcessor;
};

export type ScreenShareTrack = import("./use-screen-share").ScreenShareTrack;

export type ScreenShare = ScreenShareType;

const AWAY_DISCONNECT_TIMEOUT_MS = 5_000;
const MAX_TOKEN_REJOIN_ATTEMPTS = 1;
const TOKEN_REJOIN_WINDOW_MS = 60_000;

type ReconnectDisconnectCheck = {
  reason: import("livekit-client").DisconnectReason | undefined;
  wasReconnecting: boolean;
  intentionalDisconnect: boolean;
  unmounted: boolean;
};

function shouldAutoRejoinAfterDisconnect({
  reason,
  wasReconnecting,
  intentionalDisconnect,
  unmounted,
}: ReconnectDisconnectCheck): boolean {
  if (intentionalDisconnect || unmounted) return false;
  return reason === undefined && wasReconnecting;
}

function nextTokenRejoinAttempts(attempts: readonly number[], now: number): number[] | null {
  const recent = attempts.filter((attempt) => now - attempt < TOKEN_REJOIN_WINDOW_MS);
  if (recent.length >= MAX_TOKEN_REJOIN_ATTEMPTS) return null;
  return [...recent, now];
}

async function disconnectWithin(room: LiveKitRoom, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  await Promise.race([room.disconnect().catch(() => undefined), timeout]);
  clearTimeout(timer);
}

type DeafenTransition = {
  enabled: boolean;
  micEnabled: boolean;
};

function setAudioContextSuspended(audioContext: AudioContext | null, suspended: boolean) {
  if (!audioContext || audioContext.state === "closed") return Promise.resolve();
  if (suspended) return audioContext.suspend();
  return audioContext.resume();
}

function suspendAudioForDeafen(
  audioContextRef: { readonly current: AudioContext | null },
  deafenRef: { readonly current: boolean },
): void {
  if (!deafenRef.current) return;
  void setAudioContextSuspended(audioContextRef.current, true);
}

function publishFlag(room: LiveKitRoom | null, topic: string, enabled: boolean) {
  if (!room) return;
  void room.localParticipant
    .publishData(flagStatePayload(enabled), { reliable: true, topic })
    .catch(() => {
      // best-effort: falha ao publicar o estado não deve interromper o áudio
    });
}

function publishDeafenState(room: LiveKitRoom | null, enabled: boolean) {
  publishFlag(room, DEAFEN_DATA_TOPIC, enabled);
}

function publishPushToTalkIdleState(room: LiveKitRoom | null, idle: boolean) {
  publishFlag(room, PUSH_TO_TALK_DATA_TOPIC, idle);
}

async function publishPreparedMicTrack(
  room: LiveKitRoom,
  track: LocalAudioTrack,
  enabled: boolean,
): Promise<void> {
  await room.localParticipant.publishTrack(
    track as Parameters<typeof room.localParticipant.publishTrack>[0],
    microphonePublishOptions(),
  );
  if (enabled) return;
  await room.localParticipant.setMicrophoneEnabled(false);
}

function clearPushToTalkReleaseTimer(timerRef: {
  current: ReturnType<typeof setTimeout> | null;
}): void {
  if (timerRef.current === null) return;
  clearTimeout(timerRef.current);
  timerRef.current = null;
}

function editableDetailsFor(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return { tagName: undefined, contentEditable: false };
  }
  return { tagName: target.tagName, contentEditable: target.isContentEditable };
}

type RoomEventHandlerCtx = {
  room: LiveKitRoom;
  roomId: string;
  RoomEvent: typeof import("livekit-client").RoomEvent;
  ParticipantEvent: typeof import("livekit-client").ParticipantEvent;
  TrackEvent: typeof import("livekit-client").TrackEvent;
  Track: typeof import("livekit-client").Track;
  notificationsEnabledRef: { readonly current: boolean };
  roomRef: { current: LiveKitRoom | null };
  reconnectingRef: { current: boolean };
  voiceAudioContextRef: { readonly current: AudioContext | null };
  deafenRef: { readonly current: boolean };
  pushToTalkIdleRef: { readonly current: boolean };
  setRemoteMuted: (identity: string, muted: boolean) => void;
  setRemoteDeafened: (identity: string, deafened: boolean) => void;
  setRemotePushToTalkIdle: (identity: string, idle: boolean) => void;
  speaking: Pick<
    ReturnType<typeof useSpeakingDetection>,
    "addRemoteMicrophone" | "removeRemote" | "setServerSpeakers"
  >;
  applyParticipantVolumes: (p: import("livekit-client").RemoteParticipant) => void;
  onTrackSubscribed: (
    track: import("livekit-client").Track,
    publication: import("livekit-client").TrackPublication,
    participant: import("livekit-client").Participant,
  ) => void;
  onTrackUnsubscribed: (track: import("livekit-client").Track) => boolean;
  onLocalTrackUnpublished: (publication: import("livekit-client").LocalTrackPublication) => void;
  liveShare: Pick<
    LiveShareWatchResult,
    | "onShareTrackPublished"
    | "onShareTrackUnpublished"
    | "onParticipantDisconnected"
    | "refreshLiveShares"
    | "applyInitialShares"
    | "hasWatchIntent"
  >;
  camera: Pick<
    ReturnType<typeof useCamera>,
    | "applySubscriptionCap"
    | "onTrackSubscribed"
    | "onTrackUnsubscribed"
    | "onPublicationChanged"
    | "onLocalTrackPublished"
    | "onLocalTrackUnpublished"
    | "removeParticipant"
  >;
  syncLocalMicTrack: (room: LiveKitRoom) => void;
  onLocalSpeech: () => void;
  onDisconnected: (
    reason: import("livekit-client").DisconnectReason | undefined,
    wasReconnecting: boolean,
  ) => void;
  setConnectionState: (state: ConnectionState) => void;
  setQualities: React.Dispatch<React.SetStateAction<Record<string, ConnectionQuality>>>;
  syncParticipants: (room: LiveKitRoom) => void;
  removeParticipant: (identity: string) => void;
  closeVoiceAudioContext: (ctx?: AudioContext | null) => Promise<void>;
};

function setupRoomHandlers(ctx: RoomEventHandlerCtx): void {
  const shareViewers = new Set<string>();
  const {
    room,
    roomId,
    RoomEvent,
    ParticipantEvent,
    TrackEvent,
    Track,
    notificationsEnabledRef,
    roomRef,
    reconnectingRef,
    voiceAudioContextRef,
    deafenRef,
    pushToTalkIdleRef,
    setRemoteMuted,
    setRemoteDeafened,
    setRemotePushToTalkIdle,
    speaking,
    applyParticipantVolumes,
    onTrackSubscribed,
    onTrackUnsubscribed,
    onLocalTrackUnpublished,
    liveShare,
    camera,
    syncLocalMicTrack,
    setConnectionState,
    setQualities,
    syncParticipants,
    removeParticipant,
    closeVoiceAudioContext,
    onLocalSpeech,
    onDisconnected,
  } = ctx;

  room.on(RoomEvent.TrackPublished, (publication, participant) => {
    if (camera.onPublicationChanged(room, publication, participant)) syncParticipants(room);
    liveShare.onShareTrackPublished(room, publication, participant);
    if (publication.source === Track.Source.ScreenShare) playVoiceActionSound("screen-share-start");
  });

  room.on(RoomEvent.TrackUnpublished, (publication, participant) => {
    if (camera.onPublicationChanged(room, publication, participant)) syncParticipants(room);
    liveShare.onShareTrackUnpublished(room, participant);
    if (publication.source === Track.Source.ScreenShare) playVoiceActionSound("screen-share-stop");
  });

  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
    camera.onTrackSubscribed(room, track);
    const isShare =
      publication.source === Track.Source.ScreenShare ||
      publication.source === Track.Source.ScreenShareAudio;
    if (isShare && !liveShare.hasWatchIntent(participant.identity)) {
      publication.setSubscribed(false);
      return;
    }

    if (track.kind !== Track.Kind.Audio) {
      onTrackSubscribed(track, publication, participant);
      if (track.source === Track.Source.ScreenShare)
        announceShareViewer(room, participant.identity, true);
      return;
    }

    track.on(TrackEvent.AudioPlaybackStarted, () =>
      suspendAudioForDeafen(voiceAudioContextRef, deafenRef),
    );
    track.on(TrackEvent.AudioPlaybackFailed, () =>
      suspendAudioForDeafen(voiceAudioContextRef, deafenRef),
    );

    if (!participant.isLocal && publication.source === Track.Source.Microphone) {
      speaking.addRemoteMicrophone(participant.identity, track);
    }

    const el = track.attach();
    el.style.display = "none";
    document.body.appendChild(el);

    if (participant.isLocal) return;

    if (publication.source === Track.Source.Microphone) {
      setRemoteMuted(participant.identity, publication.isMuted);
      applyParticipantVolumes(participant);
      return;
    }
    if (publication.source === Track.Source.ScreenShareAudio) {
      applyVolumeWithElementMuted(el, () => applyParticipantVolumes(participant));
      return;
    }
    applyParticipantVolumes(participant);
  });

  room.on(RoomEvent.TrackUnsubscribed, (track, _publication, participant) => {
    if (camera.onTrackUnsubscribed(track, participant)) return;
    if (track.source === Track.Source.Microphone)
      speaking.removeRemote(participant.identity, track);
    if (track.source !== Track.Source.ScreenShare) {
      track.detach().forEach((el) => el.remove());
      return;
    }
    onTrackUnsubscribed(track);
    announceShareViewer(room, participant.identity, false);
  });

  room.on(RoomEvent.TrackMuted, (publication, participant) => {
    if (camera.onPublicationChanged(room, publication, participant)) {
      syncParticipants(room);
      return;
    }
    if (publication.source !== Track.Source.Microphone) return;

    if (participant.isLocal) {
      syncLocalMicTrack(room);
      return;
    }

    setRemoteMuted(participant.identity, true);
  });

  room.on(RoomEvent.TrackUnmuted, (publication, participant) => {
    if (camera.onPublicationChanged(room, publication, participant)) {
      syncParticipants(room);
      return;
    }
    if (publication.source !== Track.Source.Microphone) return;

    if (participant.isLocal) {
      syncLocalMicTrack(room);
      return;
    }

    setRemoteMuted(participant.identity, false);
  });

  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    const localIdentity = room.localParticipant.identity;
    const rawIdentities = speakers.map((p) => p.identity);
    if (localSpoke(rawIdentities, localIdentity)) onLocalSpeech();
    speaking.setServerSpeakers(remoteSpeakerIdentities(rawIdentities, localIdentity));
  });

  room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
    setQualities((prev) => setIdentityValue(prev, participant.identity, quality));
  });

  room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
    if (!participant) return;
    if (topic === SHARE_VIEWER_TOPIC) {
      if (!room.localParticipant.getTrackPublication(Track.Source.ScreenShare)) return;
      const change = updateShareViewers(shareViewers, participant.identity, payload);
      if (change) playVoiceActionSound(change);
      return;
    }
    if (topic === PUSH_TO_TALK_DATA_TOPIC) {
      const idle = pushToTalkStateFromPayload(payload);
      if (idle !== null) setRemotePushToTalkIdle(participant.identity, idle);
      return;
    }
    if (topic !== DEAFEN_DATA_TOPIC) return;
    const deafened = deafenStateFromPayload(payload);
    if (deafened === null) return;
    setRemoteDeafened(participant.identity, deafened);
  });

  room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
    suspendAudioForDeafen(voiceAudioContextRef, deafenRef);
  });

  room.localParticipant.on(ParticipantEvent.AudioStreamAcquired, () => {
    queueMicrotask(() => suspendAudioForDeafen(voiceAudioContextRef, deafenRef));
  });

  room.on(RoomEvent.LocalTrackPublished, (publication) => {
    if (camera.onLocalTrackPublished(publication)) {
      syncParticipants(room);
      return;
    }
    if (publication.source !== Track.Source.ScreenShare) return;

    playVoiceActionSound("screen-share-start");
  });

  room.on(RoomEvent.LocalTrackUnpublished, (publication) => {
    if (camera.onLocalTrackUnpublished(publication)) syncParticipants(room);
    onLocalTrackUnpublished(publication);
    if (publication.source !== Track.Source.ScreenShare) return;

    shareViewers.clear();
    playVoiceActionSound("screen-share-stop");
  });

  const markReconnecting = () => {
    if (roomRef.current === room) reconnectingRef.current = true;
    setConnectionState("reconnecting");
  };
  room.on(RoomEvent.Reconnecting, markReconnecting);
  room.on(RoomEvent.SignalReconnecting, markReconnecting);
  room.on(RoomEvent.Reconnected, () => {
    if (roomRef.current === room) reconnectingRef.current = false;
    setConnectionState("connected");
    liveShare.applyInitialShares(room);
    camera.applySubscriptionCap(room);
  });

  room.on(RoomEvent.ParticipantConnected, (participant) => {
    syncParticipants(room);
    liveShare.applyInitialShares(room);
    camera.applySubscriptionCap(room);

    const name = participant.name || participant.identity;
    if (participant.identity === room.localParticipant.identity) return;
    publishDeafenState(room, deafenRef.current);
    publishPushToTalkIdleState(room, pushToTalkIdleRef.current);

    if (
      typeof document !== "undefined" &&
      canNotify(notificationsEnabledRef.current, document.hidden)
    ) {
      void showLocalNotification("Chamada de voz", {
        body: `${name} entrou na chamada`,
        tag: `voice:${roomId}`,
        data: { roomId, url: `/?room=${encodeURIComponent(roomId)}` },
      });
    }

    playVoiceActionSound("join");
  });

  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const name = participant.name || participant.identity;
    removeParticipant(participant.identity);
    camera.removeParticipant(participant.identity);
    syncParticipants(room);
    liveShare.onParticipantDisconnected(room, participant.identity);
    shareViewers.delete(participant.identity);
    playVoiceActionSound("leave");

    if (
      typeof document !== "undefined" &&
      canNotify(notificationsEnabledRef.current, document.hidden)
    ) {
      void showLocalNotification("Chamada de voz", {
        body: `${name} saiu da chamada`,
        tag: `voice:${roomId}`,
        data: { roomId, url: `/?room=${encodeURIComponent(roomId)}` },
      });
    }
  });

  room.on(RoomEvent.Disconnected, (reason) => {
    void closeVoiceAudioContext();
    setConnectionState("connected");
    if (roomRef.current !== room) return;
    const wasReconnecting = reconnectingRef.current;
    reconnectingRef.current = false;
    roomRef.current = null;
    onDisconnected(reason, wasReconnecting);
  });
}

export function useVoice(options?: UseVoiceOptions) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [awayInfo, setAwayInfo] = useState<AwayInfo | null>(null);
  const [exitNotice, setExitNotice] = useState<ExitNotice | null>(null);
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [micOn, setMicOn] = useState(true);
  const [micDevices, setMicDevices] = useState<MicDevice[]>([]);
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [cameraDeviceCount, setCameraDeviceCount] = useState<number | null>(null);
  const [selectedMic, setSelectedMic] = useState<string | null>(() => {
    if (typeof localStorage === "undefined") return null;
    return readMicDeviceId(localStorage);
  });
  const [selfMonitor, setSelfMonitor] = useState(false);
  const [pushToTalkEnabled, setPushToTalkEnabledState] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return readPushToTalkEnabled(localStorage);
  });
  const [pushToTalkBinding, setPushToTalkBindingState] = useState(() =>
    readPushToTalkBinding(typeof localStorage === "undefined" ? null : localStorage),
  );
  const [error, setError] = useState<string | null>(null);
  const [joinFailure, setJoinFailure] = useState<RoomJoinFailure | null>(null);
  const [deafen, setDeafen] = useState(false);
  const [localMicTrack, setLocalMicTrack] = useState<LocalAudioTrack | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connected");
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [qualities, setQualities] = useState<Record<string, ConnectionQuality>>({});
  const [deafenedParticipants, setDeafenedParticipants] = useState<Record<string, boolean>>({});
  const [pushToTalkIdleParticipants, setPushToTalkIdleParticipants] = useState<
    Record<string, boolean>
  >({});
  const [hardMuted, setHardMuted] = useState(false);

  const roomRef = useRef<LiveKitRoom | null>(null);
  const statusRef = useRef(status);
  const activeRoomIdRef = useRef(activeRoomId);
  const awayInfoRef = useRef(awayInfo);
  const exitNoticeRef = useRef(exitNotice);
  const micOnRef = useRef(micOn);
  const lastRemoteCountRef = useRef(0);
  const lastLocalSpeechAtRef = useRef(0);
  const onReturnedRef = useRef(options?.onReturned);
  const sendVoiceLeaveRef = useRef(options?.sendVoiceLeave);
  const voiceAudioContextRef = useRef<AudioContext | null>(null);
  const connectionAttemptRef = useRef(0);
  const reconnectingRef = useRef(false);
  const intentionalDisconnectRef = useRef(false);
  const unmountedRef = useRef(false);
  const tokenAbortRef = useRef<AbortController | null>(null);
  const tokenRejoinAttemptsRef = useRef<number[]>([]);
  const autoRejoinRef = useRef<
    ((roomId: string, connectOptions?: ConnectOptions) => Promise<boolean>) | null
  >(null);
  const hardMutedRef = useRef(hardMuted);
  const micPermissionRef = useRef(false);
  const listenOnlyRef = useRef(false);
  const joinErrorMessageRef = useRef<string | null>(null);
  const idlePermissionGateRef = useRef<IdlePermissionGate | null>(null);
  const selectedDeviceIdRef = useRef(selectedMic);
  const deafenRef = useRef(deafen);
  deafenRef.current = deafen;
  hardMutedRef.current = hardMuted;
  statusRef.current = status;
  activeRoomIdRef.current = activeRoomId;
  awayInfoRef.current = awayInfo;
  exitNoticeRef.current = exitNotice;
  micOnRef.current = micOn;
  onReturnedRef.current = options?.onReturned;
  sendVoiceLeaveRef.current = options?.sendVoiceLeave;
  const screenShareAudioSourceRef = useRef<ScreenShareAudioSource | null>(null);
  const deafenTransitionRef = useRef<Promise<void>>(Promise.resolve());
  const micEnabledBeforeDeafenRef = useRef(true);
  const pushToTalkTransitionRef = useRef<Promise<void>>(Promise.resolve());
  const pushToTalkPressedRef = useRef(false);
  const pushToTalkMicOpenRef = useRef(false);
  const pushToTalkReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushToTalkIdleRef = useRef(false);
  const pushToTalkEnabledRef = useRef(pushToTalkEnabled);
  const pushToTalkBindingRef = useRef(pushToTalkBinding);
  const notificationsEnabledRef = useRef(
    typeof localStorage === "undefined" ? false : initialNotificationsEnabled(localStorage),
  );

  selectedDeviceIdRef.current = selectedMic;
  idlePermissionGateRef.current ??= createIdlePermissionGate(requestIdleDetectionPermission);
  pushToTalkEnabledRef.current = pushToTalkEnabled;
  pushToTalkBindingRef.current = pushToTalkBinding;

  const camera = useCamera({ roomRef, deviceCount: cameraDeviceCount });
  const applyCameraSubscriptionCap = camera.applySubscriptionCap;
  const handleCameraTrackSubscribed = camera.onTrackSubscribed;
  const handleCameraTrackUnsubscribed = camera.onTrackUnsubscribed;
  const handleCameraPublicationChanged = camera.onPublicationChanged;
  const handleLocalCameraTrackPublished = camera.onLocalTrackPublished;
  const handleLocalCameraTrackUnpublished = camera.onLocalTrackUnpublished;
  const removeCameraParticipant = camera.removeParticipant;
  const resetCameraState = camera.resetState;

  const {
    volumes,
    screenShareVolumes,
    mutedParticipants,
    screenShareMutedParticipants,
    applyParticipantVolumes,
    removeParticipant: removeParticipantVolume,
    setParticipantVolume,
    setScreenShareVolume,
    setLocalMute,
    toggleLocalMute,
    setLocalScreenShareMute,
    toggleLocalScreenShareMute,
    setRemoteMuted,
    resetState: resetParticipantVolumeState,
  } = useParticipantVolume(roomRef, screenShareAudioSourceRef);

  const {
    screenShareEnabled,
    screenShares,
    localPreview,
    echoWarning: screenShareEchoWarning,
    setScreenShare: setScreenShareForRoom,
    applyScreenShareIntent,
    onTrackSubscribed,
    onTrackUnsubscribed,
    onLocalTrackUnpublished,
    resetState: resetScreenShareState,
  } = useScreenShare();

  const {
    liveShares,
    watchingIdentities,
    watchShare: watchShareInRoom,
    stopWatchingShare: stopWatchingShareInRoom,
    applyInitialShares,
    refreshLiveShares,
    hasWatchIntent,
    onShareTrackPublished,
    onShareTrackUnpublished,
    onParticipantDisconnected,
    resetState: resetLiveShareState,
  } = useLiveShareWatch();

  const screenShareHealth = useScreenShareHealth(
    roomRef,
    status === "connected" && screenShareEnabled,
  );

  const {
    noiseFilter,
    krispSupported,
    micProcessorRevision,
    ensureKrispLoaded,
    createKrispProcessor,
    attachKrispNoiseFilter,
    applyInitialProcessor,
    setNoiseFilter: setKrispFilter,
    resetState: resetKrispFilterState,
  } = useKrispFilter();

  const noiseFilterSkippedRef = useRef(false);

  const prepareMicTrack = useCallback(
    async ({ room, audioContext, processor }: MicTrackPreparation): Promise<LocalAudioTrack> => {
      const [createdTrack] = await room.localParticipant.createTracks({
        audio: audioCaptureOptions(selectedDeviceIdRef.current),
        video: false,
      });
      if (!createdTrack) throw new MicrophoneUnavailableError();
      const track = createdTrack as LocalAudioTrack;
      track.setAudioContext(audioContext);
      if (!processor) return track;
      const filterApplied = await applyInitialProcessor(track, processor);
      if (!filterApplied) noiseFilterSkippedRef.current = true;
      return track;
    },
    [applyInitialProcessor],
  );

  const announceSkippedNoiseFilter = useCallback(() => {
    if (!noiseFilterSkippedRef.current) return;
    noiseFilterSkippedRef.current = false;
    setError(NOISE_FILTER_SKIPPED_ON_JOIN_MESSAGE);
  }, []);

  const onLocalSpeech = useCallback(() => {
    lastLocalSpeechAtRef.current = Date.now();
  }, []);

  const getLocalIdentity = useCallback(() => roomRef.current?.localParticipant.identity, []);

  const speaking = useSpeakingDetection({
    connected: status === "connected",
    micOpen: micOn,
    localMicTrack,
    micProcessorRevision,
    audioContextRef: voiceAudioContextRef,
    getLocalIdentity,
    onLocalSpeech,
  });
  const resetSpeaking = speaking.reset;
  const removeSpeaker = speaking.removeRemote;

  pushToTalkIdleRef.current = pushToTalkEnabled && !hardMuted;

  const syncParticipants = useCallback(
    (room: LiveKitRoom) => {
      const remoteParticipants = Array.from(room.remoteParticipants.values());
      lastRemoteCountRef.current = remoteParticipants.length;
      const localIdentity = room.localParticipant.identity;
      const next = [room.localParticipant, ...remoteParticipants].map((participant) => {
        const cameraPublication = participant.getTrackPublication(Track.Source.Camera);
        return callParticipantFrom(
          {
            identity: participant.identity,
            name: participant.name || participant.identity,
            cameraOn: cameraPublication !== undefined && !cameraPublication.isMuted,
          },
          localIdentity,
        );
      });
      setParticipants((prev) => reuseCallParticipants(prev, next));
      for (const participant of remoteParticipants) applyParticipantVolumes(participant);
    },
    [applyParticipantVolumes],
  );

  const setRemoteDeafened = useCallback((identity: string, deafened: boolean) => {
    setDeafenedParticipants((prev) => setIdentityValue(prev, identity, deafened));
  }, []);

  const setRemotePushToTalkIdle = useCallback((identity: string, idle: boolean) => {
    setPushToTalkIdleParticipants((prev) => setIdentityValue(prev, identity, idle));
  }, []);

  const removeParticipant = useCallback(
    (identity: string) => {
      removeParticipantVolume(identity);
      removeSpeaker(identity);
      setQualities((prev) => omitIdentity(prev, identity));
      setDeafenedParticipants((prev) => omitIdentity(prev, identity));
      setPushToTalkIdleParticipants((prev) => omitIdentity(prev, identity));
    },
    [removeSpeaker, removeParticipantVolume],
  );

  const resetRoomState = useCallback(() => {
    setParticipants([]);
    setDeafen(false);
    setHardMuted(false);
    setLocalMicTrack(null);
    setQualities({});
    setConnectedAt(null);
    setDeafenedParticipants({});
    setPushToTalkIdleParticipants({});
    resetSpeaking();
    resetParticipantVolumeState();
    resetScreenShareState();
    resetLiveShareState();
    resetKrispFilterState();
    resetCameraState();
  }, [
    resetSpeaking,
    resetParticipantVolumeState,
    resetScreenShareState,
    resetLiveShareState,
    resetKrispFilterState,
    resetCameraState,
  ]);

  const refreshMediaDevices = useCallback(async () => {
    if (typeof navigator === "undefined") return;
    if (!navigator.mediaDevices?.enumerateDevices) {
      setCameraDevices([]);
      setCameraDeviceCount(null);
      return;
    }

    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => null);
    if (!devices) {
      setMicDevices([]);
      setCameraDevices([]);
      setCameraDeviceCount(null);
      return;
    }
    setMicDevices(audioInputDevices(devices));
    const nextCameraDevices = videoInputDevices(devices);
    setCameraDevices(nextCameraDevices);
    setCameraDeviceCount(nextCameraDevices.length);
  }, []);

  const syncLocalMicTrack = useCallback((room: LiveKitRoom) => {
    const publication = room.localParticipant.getTrackPublication("microphone" as TrackSource);
    setLocalMicTrack((publication?.track ?? null) as LocalAudioTrack | null);
  }, []);

  const closeVoiceAudioContext = useCallback(async (context?: AudioContext | null) => {
    const contextToClose = context === undefined ? voiceAudioContextRef.current : context;
    if (voiceAudioContextRef.current === contextToClose) voiceAudioContextRef.current = null;
    const audioContext = contextToClose;
    if (!audioContext || audioContext.state === "closed") return;
    await audioContext.close().catch(() => undefined);
  }, []);

  const announceVoiceLeave = useCallback(() => {
    const roomId = activeRoomIdRef.current;
    const sid = roomRef.current?.localParticipant.sid;
    if (!sid || roomId === null) return;
    sendVoiceLeaveRef.current?.({ roomId, sid });
  }, []);

  const markIntentionalLeave = useCallback(() => {
    intentionalDisconnectRef.current = true;
    reconnectingRef.current = false;
    tokenAbortRef.current?.abort();
    tokenAbortRef.current = null;
  }, []);

  const disconnect = useCallback(async () => {
    const wasConnected = roomRef.current !== null;
    markIntentionalLeave();
    stopIdleDetection();
    connectionAttemptRef.current += 1;
    announceVoiceLeave();
    await roomRef.current?.disconnect();
    await closeVoiceAudioContext();
    roomRef.current = null;
    setStatus("idle");
    setActiveRoomId(null);
    resetRoomState();
    setAwayInfo(null);
    setExitNotice(null);
    setJoinFailure(null);
    if (wasConnected) playVoiceActionSound("leave");
  }, [announceVoiceLeave, closeVoiceAudioContext, markIntentionalLeave, resetRoomState]);

  const captureSession = useCallback(
    (roomId: string): SessionSnapshot => ({
      roomId,
      deafen: deafenRef.current,
      hardMuted: hardMutedRef.current,
      listenOnly: listenOnlyRef.current,
      micEnabled: micEnabledToRestore({
        deafen: deafenRef.current,
        micBeforeDeafen: micEnabledBeforeDeafenRef.current,
        micOn: micOnRef.current,
      }),
    }),
    [],
  );

  const leaveRoomQuietly = useCallback(async () => {
    markIntentionalLeave();
    stopIdleDetection();
    const room = roomRef.current;
    connectionAttemptRef.current += 1;
    roomRef.current = null;
    if (room) await disconnectWithin(room, AWAY_DISCONNECT_TIMEOUT_MS);
    await closeVoiceAudioContext();
    setConnectionState("connected");
    setActiveRoomId(null);
    resetRoomState();
  }, [closeVoiceAudioContext, markIntentionalLeave, resetRoomState]);

  const parkSession = useCallback(
    async (park: (snapshot: SessionSnapshot) => void) => {
      stopIdleDetection();
      const roomId = activeRoomIdRef.current;
      if (statusRef.current !== "connected" || roomId === null) return;

      const snapshot = captureSession(roomId);
      await leaveRoomQuietly();
      park(snapshot);
    },
    [captureSession, leaveRoomQuietly],
  );

  const goAway = useCallback(
    (reason: AwayReason) =>
      parkSession((snapshot) => {
        setAwayInfo({ ...snapshot, reason });
        setStatus("away");
      }),
    [parkSession],
  );

  const leaveForInactivity = useCallback(
    () =>
      parkSession((snapshot) => {
        setExitNotice({ ...snapshot, reason: "inactivity" });
        setStatus("idle");
      }),
    [parkSession],
  );

  const endAway = useCallback((reason: "room_empty" | "quiet") => {
    const info = awayInfoRef.current;
    if (statusRef.current !== "away" || info === null) return;

    setAwayInfo(null);
    if (reason === "quiet") {
      setStatus("idle");
      return;
    }
    setExitNotice({
      roomId: info.roomId,
      micEnabled: info.micEnabled,
      deafen: info.deafen,
      hardMuted: info.hardMuted,
      listenOnly: info.listenOnly,
      reason,
    });
    setStatus("idle");
  }, []);

  const handleDisconnected = useCallback(
    (reason: import("livekit-client").DisconnectReason | undefined, wasReconnecting: boolean) => {
      stopIdleDetection();
      const roomId = activeRoomIdRef.current;
      const snapshot = roomId === null ? null : captureSession(roomId);
      const canRejoin =
        snapshot !== null &&
        shouldAutoRejoinAfterDisconnect({
          reason,
          wasReconnecting,
          intentionalDisconnect: intentionalDisconnectRef.current,
          unmounted: unmountedRef.current,
        });
      if (canRejoin) {
        const nextAttempts = nextTokenRejoinAttempts(tokenRejoinAttemptsRef.current, Date.now());
        if (nextAttempts !== null) {
          tokenRejoinAttemptsRef.current = nextAttempts;
          void autoRejoinRef.current?.(snapshot.roomId, {
            micEnabled: snapshot.micEnabled,
            deafen: snapshot.deafen,
            hardMuted: snapshot.hardMuted,
            listenOnly: snapshot.listenOnly,
          });
          return;
        }
      }

      const route = disconnectRouteFor(reason, lastRemoteCountRef.current);
      setActiveRoomId(null);
      resetRoomState();

      if (route === "default" || snapshot === null) {
        setStatus("idle");
        setError(voiceDisconnectMessageFor(reason));
        return;
      }
      if (route === "away") {
        setAwayInfo({ ...snapshot, reason: "connection" });
        setStatus("away");
        return;
      }
      setExitNotice({ ...snapshot, reason: "connection" });
      setStatus("idle");
    },
    [captureSession, resetRoomState],
  );

  const getLastLocalSpeechAt = useCallback(() => lastLocalSpeechAtRef.current, []);

  const watchShare = useCallback(
    (identity: string) => {
      const room = roomRef.current;
      if (room) watchShareInRoom(room, identity);
    },
    [watchShareInRoom],
  );

  const stopWatchingShare = useCallback(
    (identity: string) => {
      const room = roomRef.current;
      if (room) stopWatchingShareInRoom(room, identity);
    },
    [stopWatchingShareInRoom],
  );

  const setMicEnabled = useCallback(
    async (enabled: boolean, { silent = false }: { silent?: boolean } = {}) => {
      const room = roomRef.current;
      const participant = room?.localParticipant;
      if (!participant) return;

      const options = enabled ? audioCaptureOptions(selectedDeviceIdRef.current) : undefined;

      await participant.setMicrophoneEnabled(enabled, options, microphonePublishOptions());
      const track = participant.getTrackPublication("microphone" as TrackSource)?.track as
        LocalAudioTrack | undefined;
      if (enabled && track) await attachKrispNoiseFilter(track, setError);
      if (enabled) listenOnlyRef.current = false;
      syncLocalMicTrack(room);
      setMicOn(enabled);
      if (!silent) playVoiceActionSound(enabled ? "unmute" : "mute");
    },
    [attachKrispNoiseFilter, syncLocalMicTrack],
  );

  const setMicDevice = useCallback(async (deviceId: string) => {
    try {
      await applyMicDeviceChoice({
        deviceId,
        room: roomRef.current,
        storage: typeof localStorage === "undefined" ? null : localStorage,
        onSelected: setSelectedMic,
      });
    } catch {
      setError("Não consegui trocar o microfone.");
    }
  }, []);

  const setNoiseFilter = useCallback(
    async (enabled: boolean) => {
      await setKrispFilter(enabled, roomRef, setError);
    },
    [setKrispFilter],
  );

  const updateDeafenState = useCallback(
    async ({ enabled, micEnabled }: DeafenTransition) => {
      const audioContext = voiceAudioContextRef.current;

      if (enabled) {
        await Promise.all([setMicEnabled(false), setAudioContextSuspended(audioContext, true)]);
        publishDeafenState(roomRef.current, true);
        return;
      }

      const restoredMic = microphoneEnabledAfterDeafenEnd(pushToTalkEnabledRef.current, micEnabled);
      await Promise.all([
        setMicEnabled(restoredMic),
        setAudioContextSuspended(audioContext, false),
      ]);
      publishDeafenState(roomRef.current, false);
    },
    [setMicEnabled],
  );

  const queueDeafenState = useCallback(
    (transition: DeafenTransition) => {
      const pending = deafenTransitionRef.current.then(() => updateDeafenState(transition));
      deafenTransitionRef.current = pending.then(
        () => setError(null),
        () => setError("Não consegui alterar o mudo total."),
      );
    },
    [updateDeafenState],
  );

  const requestIdlePermission = useCallback(() => {
    if (!isIdleDetectionSupported()) return;
    idlePermissionGateRef.current?.request();
  }, []);

  const joinRoom = useCallback(
    async (
      roomId: string,
      connectOptions?: ConnectOptions,
      isAutoRejoin = false,
    ): Promise<boolean> => {
      primeVoiceSounds();
      requestIdlePermission();
      if (roomRef.current) await disconnect();
      if (unmountedRef.current) return false;
      intentionalDisconnectRef.current = false;
      reconnectingRef.current = false;
      if (!isAutoRejoin) tokenRejoinAttemptsRef.current = [];
      tokenAbortRef.current?.abort();
      const tokenController = new AbortController();
      tokenAbortRef.current = tokenController;
      const attemptId = connectionAttemptRef.current + 1;
      connectionAttemptRef.current = attemptId;

      setError(null);
      setJoinFailure(null);
      joinErrorMessageRef.current = null;
      setStatus("connecting");
      setActiveRoomId(roomId);
      const listenOnly = connectOptions?.listenOnly === true;
      let preparedMicTrack: LocalAudioTrack | null = null;
      let attemptAudioContext: AudioContext | null = null;
      let connectingRoom: LiveKitRoom | null = null;

      try {
        const [client, tokenResponse, initialProcessor] = await Promise.all([
          (async () => {
            const c = await import("livekit-client");
            screenShareAudioSourceRef.current = c.Track.Source.ScreenShareAudio;
            return c;
          })(),
          api<VoiceTokenResponse>("/api/voice/token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ room_id: roomId }),
            signal: tokenController.signal,
          }),
          createKrispProcessor(),
        ]);
        if (tokenAbortRef.current === tokenController) tokenAbortRef.current = null;
        if (connectionAttemptRef.current !== attemptId || tokenController.signal.aborted) {
          return false;
        }
        const { Room, RoomEvent, ParticipantEvent, TrackEvent, Track } = client;
        const { token, url } = tokenResponse;

        const voiceAudioContext = new (
          window.AudioContext ??
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        )();
        attemptAudioContext = voiceAudioContext;
        voiceAudioContextRef.current = voiceAudioContext;
        const room = new Room({
          adaptiveStream: screenShareAdaptiveStreamSettings(),
          dynacast: true,
          disconnectOnPageLeave: true,
          webAudioMix: { audioContext: voiceAudioContext },
          audioCaptureDefaults: roomAudioCaptureDefaults(),
          publishDefaults: {
            videoCodec: "h264",
            simulcast: false,
          },
        });
        connectingRoom = room;
        roomRef.current = room;

        setupRoomHandlers({
          room,
          roomId,
          RoomEvent,
          ParticipantEvent,
          TrackEvent,
          Track,
          notificationsEnabledRef,
          roomRef,
          reconnectingRef,
          voiceAudioContextRef,
          deafenRef,
          pushToTalkIdleRef,
          setRemoteMuted,
          setRemoteDeafened,
          setRemotePushToTalkIdle,
          speaking: {
            addRemoteMicrophone: speaking.addRemoteMicrophone,
            removeRemote: speaking.removeRemote,
            setServerSpeakers: speaking.setServerSpeakers,
          },
          applyParticipantVolumes,
          onTrackSubscribed,
          onTrackUnsubscribed,
          onLocalTrackUnpublished,
          liveShare: {
            onShareTrackPublished,
            onShareTrackUnpublished,
            onParticipantDisconnected,
            refreshLiveShares,
            applyInitialShares,
            hasWatchIntent,
          },
          camera: {
            applySubscriptionCap: applyCameraSubscriptionCap,
            onTrackSubscribed: handleCameraTrackSubscribed,
            onTrackUnsubscribed: handleCameraTrackUnsubscribed,
            onPublicationChanged: handleCameraPublicationChanged,
            onLocalTrackPublished: handleLocalCameraTrackPublished,
            onLocalTrackUnpublished: handleLocalCameraTrackUnpublished,
            removeParticipant: removeCameraParticipant,
          },
          syncLocalMicTrack,
          onLocalSpeech,
          onDisconnected: handleDisconnected,
          setConnectionState,
          setQualities,
          syncParticipants,
          removeParticipant,
          closeVoiceAudioContext,
        });

        if (!listenOnly) {
          preparedMicTrack = await prepareMicTrack({
            room,
            audioContext: voiceAudioContext,
            processor: initialProcessor,
          });
        }

        if (connectionAttemptRef.current !== attemptId) {
          preparedMicTrack?.stop();
          if (roomRef.current === room) roomRef.current = null;
          await closeVoiceAudioContext(voiceAudioContext);
          return false;
        }

        await room.connect(url, token);
        if (connectionAttemptRef.current !== attemptId) {
          await room.disconnect();
          preparedMicTrack?.stop();
          await closeVoiceAudioContext(voiceAudioContext);
          return false;
        }
        const micEnabledAtStart =
          preparedMicTrack !== null &&
          initialMicEnabled(pushToTalkEnabledRef.current, connectOptions?.micEnabled);
        if (preparedMicTrack) {
          await publishPreparedMicTrack(room, preparedMicTrack, micEnabledAtStart);
          micPermissionRef.current = true;
        }

        listenOnlyRef.current = listenOnly;
        setMicOn(micEnabledAtStart);
        syncLocalMicTrack(room);
        setStatus("connected");
        setConnectedAt(Date.now());
        startIdleDetection();
        setConnectionState("connected");
        setActiveRoomId(roomId);
        syncParticipants(room);
        applyInitialShares(room);
        setAwayInfo(null);
        setExitNotice(null);
        const hardMutedAtStart =
          pushToTalkEnabledRef.current && (connectOptions?.hardMuted === true || listenOnly);
        hardMutedRef.current = hardMutedAtStart;
        setHardMuted(hardMutedAtStart);
        publishPushToTalkIdleState(room, pushToTalkEnabledRef.current && !hardMutedAtStart);
        if (connectOptions?.deafen) {
          micEnabledBeforeDeafenRef.current = connectOptions.micEnabled ?? true;
          deafenRef.current = true;
          setDeafen(true);
          queueDeafenState({ enabled: true, micEnabled: micEnabledBeforeDeafenRef.current });
        }
        playVoiceActionSound("join");
        announceSkippedNoiseFilter();
        return true;
      } catch (err) {
        if (tokenAbortRef.current === tokenController) tokenAbortRef.current = null;
        if (connectingRoom && roomRef.current === connectingRoom) roomRef.current = null;
        await connectingRoom?.disconnect().catch(() => undefined);
        preparedMicTrack?.stop();
        await closeVoiceAudioContext(attemptAudioContext);
        if (connectionAttemptRef.current !== attemptId || tokenController.signal.aborted) {
          return false;
        }
        setStatus("idle");
        setActiveRoomId(null);
        resetRoomState();
        roomRef.current = null;
        if (isSessionRejected(err)) return false;
        joinErrorMessageRef.current = voiceJoinErrorMessageFor(err);
        setJoinFailure(roomJoinFailureFor(roomId, err));
        return false;
      }
    },
    [
      disconnect,
      requestIdlePermission,
      handleDisconnected,
      onLocalSpeech,
      queueDeafenState,
      applyParticipantVolumes,
      setRemoteMuted,
      setRemoteDeafened,
      createKrispProcessor,
      prepareMicTrack,
      announceSkippedNoiseFilter,
      closeVoiceAudioContext,
      syncParticipants,
      removeParticipant,
      speaking,
      setRemotePushToTalkIdle,
      syncLocalMicTrack,
      onTrackSubscribed,
      onTrackUnsubscribed,
      onLocalTrackUnpublished,
      onShareTrackPublished,
      onShareTrackUnpublished,
      onParticipantDisconnected,
      refreshLiveShares,
      applyInitialShares,
      hasWatchIntent,
      applyCameraSubscriptionCap,
      handleCameraTrackSubscribed,
      handleCameraTrackUnsubscribed,
      handleCameraPublicationChanged,
      handleLocalCameraTrackPublished,
      handleLocalCameraTrackUnpublished,
      removeCameraParticipant,
      resetRoomState,
    ],
  );

  const connect = useCallback(
    (roomId: string, connectOptions?: ConnectOptions) => joinRoom(roomId, connectOptions, false),
    [joinRoom],
  );

  autoRejoinRef.current = (roomId: string, connectOptions?: ConnectOptions) =>
    joinRoom(roomId, connectOptions, true);

  const returnToRoom = useCallback(async () => {
    const target = awayInfoRef.current ?? exitNoticeRef.current;
    if (target === null) return;

    const wasAway = awayInfoRef.current !== null;
    const connected = await connect(target.roomId, {
      micEnabled: target.micEnabled,
      deafen: target.deafen,
      hardMuted: target.hardMuted,
      listenOnly: target.listenOnly,
    });
    if (connected) {
      onReturnedRef.current?.();
      return;
    }
    if (!wasAway) return;
    setStatus("away");
    setJoinFailure(null);
    setError(joinErrorMessageRef.current);
  }, [connect]);

  const applyDeafen = useCallback(
    (enabled: boolean) => {
      if (enabled) micEnabledBeforeDeafenRef.current = micOn;
      deafenRef.current = enabled;
      setDeafen(enabled);
      queueDeafenState({ enabled, micEnabled: micEnabledBeforeDeafenRef.current });
    },
    [micOn, queueDeafenState],
  );

  const queuePushToTalkMicrophoneState = useCallback(
    (enabled: boolean) => {
      const transition = pushToTalkTransitionRef.current.then(() =>
        setMicEnabled(enabled, { silent: true }),
      );
      pushToTalkTransitionRef.current = transition.then(
        () => undefined,
        (err: unknown) => setError(microphoneToggleErrorMessageFor(err)),
      );
    },
    [setMicEnabled],
  );

  const setPushToTalkEnabled = useCallback(
    (enabled: boolean) => {
      pushToTalkEnabledRef.current = enabled;
      pushToTalkPressedRef.current = false;
      pushToTalkMicOpenRef.current = false;
      clearPushToTalkReleaseTimer(pushToTalkReleaseTimerRef);
      hardMutedRef.current = false;
      setHardMuted(false);
      setPushToTalkEnabledState(enabled);
      writePushToTalkEnabled(typeof localStorage === "undefined" ? null : localStorage, enabled);
      if (status === "connected") {
        queuePushToTalkMicrophoneState(!enabled && !deafenRef.current);
        publishPushToTalkIdleState(roomRef.current, enabled);
      }
    },
    [queuePushToTalkMicrophoneState, status],
  );

  const setPushToTalkBinding = useCallback((code: string, label: string) => {
    const binding = { code, label };
    pushToTalkBindingRef.current = binding;
    setPushToTalkBindingState(binding);
    writePushToTalkBinding(typeof localStorage === "undefined" ? null : localStorage, binding);
  }, []);

  const toggleDeafen = useCallback(() => {
    applyDeafen(!deafenRef.current);
  }, [applyDeafen]);

  const toggleHardMute = useCallback(() => {
    const muted = !hardMutedRef.current;
    hardMutedRef.current = muted;
    setHardMuted(muted);
    publishPushToTalkIdleState(roomRef.current, !muted);
    playVoiceActionSound(muted ? "mute" : "unmute");
    if (!muted) return;
    pushToTalkPressedRef.current = false;
    pushToTalkMicOpenRef.current = false;
    clearPushToTalkReleaseTimer(pushToTalkReleaseTimerRef);
    queuePushToTalkMicrophoneState(false);
  }, [queuePushToTalkMicrophoneState]);

  const toggleMic = useCallback(() => {
    if (deafenRef.current) {
      applyDeafen(false);
      return;
    }
    if (pushToTalkEnabledRef.current) {
      toggleHardMute();
      return;
    }
    setMicEnabled(!micOn).catch((err: unknown) => {
      setError(microphoneToggleErrorMessageFor(err));
    });
  }, [applyDeafen, micOn, setMicEnabled, toggleHardMute]);

  // --- Effects ---

  useEffect(() => {
    if (!pushToTalkEnabled || status !== "connected") return;

    const closeMicrophone = () => {
      clearPushToTalkReleaseTimer(pushToTalkReleaseTimerRef);
      if (!pushToTalkMicOpenRef.current) return;
      pushToTalkMicOpenRef.current = false;
      queuePushToTalkMicrophoneState(false);
    };
    const releaseMicrophone = () => {
      if (!pushToTalkPressedRef.current) return;
      pushToTalkPressedRef.current = false;
      const releaseDelayMs = getVoicePreferences().pushToTalkReleaseDelayMs;
      if (releaseDelayMs === 0) {
        closeMicrophone();
        return;
      }
      pushToTalkReleaseTimerRef.current = setTimeout(closeMicrophone, releaseDelayMs);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      const { tagName, contentEditable } = editableDetailsFor(event.target);
      if (
        !shouldHandlePushToTalk(
          event.code,
          pushToTalkBindingRef.current.code,
          event.repeat,
          tagName,
          contentEditable,
        )
      )
        return;
      if (deafenRef.current || hardMutedRef.current) return;
      clearPushToTalkReleaseTimer(pushToTalkReleaseTimerRef);
      pushToTalkPressedRef.current = true;
      if (pushToTalkMicOpenRef.current) return;
      pushToTalkMicOpenRef.current = true;
      queuePushToTalkMicrophoneState(true);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code !== pushToTalkBindingRef.current.code) return;
      releaseMicrophone();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releaseMicrophone);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseMicrophone);
      pushToTalkPressedRef.current = false;
      closeMicrophone();
    };
  }, [pushToTalkEnabled, queuePushToTalkMicrophoneState, status]);

  useEffect(() => {
    if (status !== "connected" && !micPermissionRef.current) return;

    void refreshMediaDevices();
    navigator.mediaDevices?.addEventListener("devicechange", refreshMediaDevices);

    return () => {
      navigator.mediaDevices?.removeEventListener("devicechange", refreshMediaDevices);
    };
  }, [status, refreshMediaDevices]);

  useEffect(() => {
    if (!selfMonitor || !localMicTrack) return;

    const element = document.createElement("audio");
    element.autoplay = true;
    element.style.display = "none";
    localMicTrack.attach(element);
    document.body.appendChild(element);

    return () => {
      localMicTrack.detach(element);
      element.remove();
    };
  }, [selfMonitor, localMicTrack]);

  useEffect(() => {
    const leaveOnPageHide = () => {
      markIntentionalLeave();
      announceVoiceLeave();
      void roomRef.current?.disconnect().catch(() => undefined);
    };

    window.addEventListener("pagehide", leaveOnPageHide);
    return () => window.removeEventListener("pagehide", leaveOnPageHide);
  }, [announceVoiceLeave, markIntentionalLeave]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      markIntentionalLeave();
      connectionAttemptRef.current += 1;
      stopIdleDetection();
      void roomRef.current?.disconnect();
      void closeVoiceAudioContext();
      roomRef.current = null;
    };
  }, [closeVoiceAudioContext, markIntentionalLeave]);

  const displayedMutedParticipants = useMemo(
    () => visibleMutedParticipants(mutedParticipants, pushToTalkIdleParticipants),
    [mutedParticipants, pushToTalkIdleParticipants],
  );
  const micEnabled = pushToTalkEnabled ? !hardMuted : micOn;
  const cameraMessage = camera.error ? cameraErrorMessageFor(camera.error) : null;

  const clearError = useCallback(() => setError(null), []);

  const setScreenShare = useCallback(
    async (enabled: boolean, intent?: ScreenShareIntent) => {
      const room = roomRef.current;
      if (!room) return;

      try {
        await setScreenShareForRoom(room, enabled, intent);
      } catch (err) {
        const message = screenShareErrorMessageFor(err);
        if (message) setError(message);
      }
    },
    [setScreenShareForRoom],
  );

  const reduceScreenQuality = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;

    try {
      await applyScreenShareIntent(room, "economy");
    } catch {
      setError("Não consegui reduzir a qualidade da transmissão.");
    }
  }, [applyScreenShareIntent]);

  return {
    status,
    activeRoomId,
    participants,
    micEnabled,
    cameraOn: camera.cameraOn,
    cameraAvailable: cameraDeviceCount !== 0,
    cameraDevices,
    activeCameraDeviceId: camera.activeDeviceId,
    cameraMessage,
    volumes,
    screenShareVolumes,
    screenShareEnabled,
    screenShareEchoWarning,
    screenShares,
    liveShares,
    watchingIdentities,
    watchShare,
    stopWatchingShare,
    micDevices,
    selectedDeviceId: selectedMic,
    noiseFilter,
    krispSupported,
    selfMonitor,
    pushToTalkEnabled,
    pushToTalkBinding,
    mutedParticipants: displayedMutedParticipants,
    deafenedParticipants,
    screenShareMutedParticipants,
    localPreview,
    deafen,
    error,
    joinFailure,
    connectionState,
    screenShareHealth,
    qualities,
    connectedAt,
    clearError,
    ensureKrispLoaded,
    connect,
    disconnect,
    awayInfo,
    exitNotice,
    goAway,
    leaveForInactivity,
    endAway,
    returnToRoom,
    getLastLocalSpeechAt,
    setMicEnabled,
    setMicDevice,
    setNoiseFilter,
    setSelfMonitor,
    setPushToTalkEnabled,
    setPushToTalkBinding,
    setParticipantVolume,
    setScreenShareVolume,
    setLocalMute,
    toggleLocalMute,
    setLocalScreenShareMute,
    toggleLocalScreenShareMute,
    setScreenShare,
    reduceScreenQuality,
    toggleDeafen,
    toggleMic,
    toggleCamera: camera.toggle,
    switchCamera: camera.switchCamera,
    switchCameraFacingMode: camera.switchFacingMode,
    prioritizeCamera: camera.prioritizeCamera,
  };
}
