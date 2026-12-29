import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  Video,
  VideoOff,
  SwitchCamera,
  HeadphoneOff,
  Headphones,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  PictureInPicture2,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CameraStage } from "@/components/vozzera/CameraStage";
import { CameraSpotlight } from "@/components/vozzera/CameraSpotlight";
import { useIsMobile } from "@/hooks/use-mobile";
import type { CameraDevice } from "@/lib/vozzera/camera";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CallControlButton } from "@/components/vozzera/CallControlButton";
import { Papo } from "@/components/vozzera/Papo";
import { ParticipantStrip } from "@/components/vozzera/ParticipantStrip";
import { SpeakingParticipantTile } from "@/components/vozzera/SpeakingParticipantTile";
import { ScreenShareStage, LocalScreenPreview } from "@/components/vozzera/ScreenShareStage";
import { CallStatusLine, VoiceStageHeading } from "@/components/vozzera/VoiceStageHeading";
import { VoiceStageJoining, VoiceStageNotice } from "@/components/vozzera/VoiceStageNotice";
import type { LiveShare, WatchIntents } from "@/lib/vozzera/screen-share-watch";
import { exitNoticeTextFor, OWN_AWAY_TEXT } from "@/lib/vozzera/away";
import type { CallTile, ExitNoticeReason } from "@/lib/vozzera/away";
import type { AwayReason } from "@/lib/vozzera/away-intent";
import type { ScreenShareHealth } from "@/lib/vozzera/voice";
import {
  featuredShareId,
  isParticipantLocallyInaudible,
  isParticipantMuted,
  screenShareHealthMessageFor,
} from "@/lib/vozzera/voice";
import { shouldRenderStrip } from "@/lib/vozzera/participant-strip";
import { useLeaveTransition } from "@/lib/vozzera/use-leave-transition";
import { useParticipantStripVisibility } from "@/lib/vozzera/use-participant-strip-visibility";
import { useCanShareScreen } from "@/lib/vozzera/use-can-share-screen";
import type { VoiceJoinFailure } from "@/lib/vozzera/voice-errors";
import { labelWithShortcut } from "@/lib/vozzera/voice-shortcuts";
import {
  callHeadcountTextFor,
  callIsReconnecting,
  isWideStageGrid,
  stageGridClassFor,
  stageModeFor,
  stageTileClassFor,
} from "@/lib/vozzera/voice-stage";
import type { ConnectionState, ScreenShare, VoiceStatus } from "@/lib/vozzera/useVoice";
import { cn } from "@/lib/utils";

type Props = {
  roomName: string;
  status: VoiceStatus;
  connectionState: ConnectionState;
  tiles: CallTile[];
  awayReason: AwayReason | null;
  exitNoticeReason: ExitNoticeReason | null;
  joinFailure?: VoiceJoinFailure | null | undefined;
  micEnabled: boolean;
  cameraOn?: boolean;
  cameraAvailable?: boolean;
  cameraMessage?: string | null;
  cameraDevices?: CameraDevice[];
  activeCameraDeviceId?: string | null;
  onToggleCamera?: () => void;
  onSelectCameraDevice?: (deviceId: string) => void;
  onSwitchCameraFacingMode?: () => void;
  onPrioritizeCamera?: (identity: string | null) => void;
  deafen: boolean;
  volumes: Record<string, number>;
  screenShareVolumes: Record<string, number>;
  mutedParticipants: Record<string, boolean>;
  deafenedParticipants: Record<string, boolean>;
  screenShareEnabled: boolean;
  screenShareEchoWarning?: string | null | undefined;
  screenShareHealth: ScreenShareHealth;
  screenShares: ScreenShare[];
  liveShares: LiveShare[];
  watchingIdentities: WatchIntents;
  localPreview: ScreenShare | null;
  qualities: Record<string, string>;
  sessionStartedAt: number | null;
  miniWindowSupported: boolean;
  miniWindowOpen: boolean;
  onToggleMic: () => void;
  onSetVolume: (identity: string, volume: number) => void;
  onSetScreenShareVolume: (identity: string, volume: number) => void;
  onToggleLocalMute: (identity: string) => void;
  onToggleLocalScreenShareMute: (identity: string) => void;
  onToggleDeafen: () => void;
  onToggleScreenShare: () => void;
  onWatchShare: (identity: string) => void;
  onStopWatchingShare: (identity: string) => void;
  onReduceLocalQuality: (() => void) | undefined;
  onToggleMiniWindow: () => void;
  onLeave: () => void;
  onReturn: () => void;
  onRetryJoin?: (() => void) | undefined;
  onJoinListenOnly?: (() => void) | undefined;
  stageHidden?: boolean | undefined;
  chatOpen?: boolean | undefined;
};

const LEAVE_LABEL = "Sair da chamada";
const CANCEL_JOIN_LABEL = "Cancelar entrada";
const SHARE_UNSUPPORTED_TEXT = "Compartilhar tela não é suportado neste dispositivo";
const SOLO_HINT_TEXT = "Quem entrar na chamada aparece aqui.";
const LISTEN_ONLY_LABEL = "Entrar só ouvindo";
const CONTROL_BAR_CLASS =
  "flex shrink-0 items-center justify-center gap-1 border-border px-2 py-3 sm:gap-3 sm:px-4";
const DESKTOP_ONLY_CLASS = "hidden md:inline-flex";

export function VoiceCallView({
  roomName,
  status,
  connectionState,
  tiles,
  awayReason,
  exitNoticeReason,
  joinFailure,
  micEnabled,
  cameraOn = false,
  cameraAvailable = false,
  cameraMessage = null,
  cameraDevices = [],
  activeCameraDeviceId = null,
  onToggleCamera,
  onSelectCameraDevice,
  onSwitchCameraFacingMode,
  onPrioritizeCamera,
  deafen,
  volumes,
  screenShareVolumes,
  mutedParticipants,
  deafenedParticipants,
  screenShareEnabled,
  screenShareEchoWarning = null,
  screenShareHealth,
  screenShares,
  liveShares,
  watchingIdentities,
  localPreview,
  qualities,
  sessionStartedAt,
  miniWindowSupported,
  miniWindowOpen,
  onToggleMic,
  onSetVolume,
  onSetScreenShareVolume,
  onToggleLocalMute,
  onToggleLocalScreenShareMute,
  onToggleDeafen,
  onToggleScreenShare,
  onWatchShare,
  onStopWatchingShare,
  onReduceLocalQuality,
  onToggleMiniWindow,
  onLeave,
  onReturn,
  onRetryJoin,
  onJoinListenOnly,
  stageHidden = false,
  chatOpen = false,
}: Readonly<Props>) {
  const isConnected = status === "connected";
  const isReconnecting = connectionState === "reconnecting";
  const showsStripReconnect = stageHidden && callIsReconnecting({ status, connectionState });
  const barEdgeClass = stageHidden ? "border-b" : "border-t";
  const canShare = useCanShareScreen();
  const isMobile = useIsMobile();
  const [spotlight, setSpotlight] = useState<{
    identity: string;
    name: string;
    openerIdentity: string;
  } | null>(null);
  const stageParticipants = useMemo(
    () =>
      tiles.map((tile) => ({
        ...tile,
        cameraOn: tile.cameraOn === true,
        isMuted: isParticipantMuted({
          identity: tile.identity,
          isLocal: tile.isLocal,
          micEnabled,
          mutedParticipants,
        }),
        isStreaming: screenShares.some((share) => share.identity === tile.identity),
        volume: volumes[tile.identity] ?? 1,
        screenShareVolume: screenShareVolumes[tile.identity] ?? 1,
      })),
    [tiles, micEnabled, mutedParticipants, screenShares, volumes, screenShareVolumes],
  );
  const spotlightParticipant = spotlight
    ? stageParticipants.find((participant) => participant.identity === spotlight.identity)
    : null;
  const openSpotlight = useCallback(
    (identity: string) => {
      const participant = tiles.find((tile) => tile.identity === identity);
      if (!participant) return;
      setSpotlight({ identity, name: participant.name, openerIdentity: identity });
    },
    [tiles],
  );
  useEffect(() => {
    if (spotlight) onPrioritizeCamera?.(spotlight.identity);
  }, [spotlight, onPrioritizeCamera]);
  useEffect(() => {
    if (spotlight && !spotlightParticipant) setSpotlight(null);
  }, [spotlight, spotlightParticipant]);
  const { leaving, leave } = useLeaveTransition(onLeave);
  const deafenLabel = labelWithShortcut(
    deafen ? "Parar de ensurdecer" : "Ensurdecer",
    "toggle-deafen",
  );
  const micLabel = labelWithShortcut(micEnabled ? "Mutar" : "Desmutar", "toggle-mic");
  const shareLabel = screenShareEnabled ? "Parar de compartilhar tela" : "Compartilhar tela";
  const miniWindowLabel = miniWindowOpen ? "Fechar mini janela de voz" : "Abrir mini janela de voz";
  const leaveLabel = status === "connecting" ? CANCEL_JOIN_LABEL : LEAVE_LABEL;
  const [selectedShareId, setSelectedShareId] = useState<string | null>(null);
  const hasScreenShares = screenShares.length > 0;
  if (!hasScreenShares && selectedShareId !== null) setSelectedShareId(null);
  const featuredId = hasScreenShares ? featuredShareId(selectedShareId, screenShares) : null;
  const featuredShare = screenShares.find((share) => share.id === featuredId);
  const featuredQuality = featuredShare ? qualities[featuredShare.identity] : undefined;
  const liveShareNames = new Map(liveShares.map((share) => [share.identity, share.name]));
  const { visible: stripVisible, toggle: toggleStrip } = useParticipantStripVisibility();
  const streamingIdentities = useMemo(
    () => new Set(screenShares.map((share) => share.identity)),
    [screenShares],
  );
  const showsStrip = hasScreenShares && shouldRenderStrip(stripVisible, tiles.length);
  const stripLabel = stripVisible ? "Ocultar participantes" : "Mostrar participantes";
  const healthMessage = screenShareHealthMessageFor(screenShareHealth);
  const showHealth =
    screenShareEnabled && healthMessage !== null && onReduceLocalQuality !== undefined;
  const mode = stageModeFor({
    status,
    hasScreenShares,
    hasExitNotice: exitNoticeReason !== null,
    hasJoinFailure: joinFailure != null,
  });
  const showsCallFacts = mode === "tiles" || mode === "shares";
  const showsSoloHint = isConnected && tiles.length === 1 && tiles[0]?.isLocal === true;

  const heading = (
    <VoiceStageHeading roomName={roomName} compact={mode === "shares"}>
      {showsCallFacts && (
        <CallStatusLine
          headcount={callHeadcountTextFor(tiles)}
          reconnecting={isReconnecting}
          sessionStartedAt={sessionStartedAt}
        />
      )}
    </VoiceStageHeading>
  );

  const leaveButton = (
    <CallControlButton
      label={leaveLabel}
      tone="danger"
      className="ml-2"
      disabled={leaving}
      onClick={leave}
    >
      <PhoneOff />
    </CallControlButton>
  );

  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex flex-col bg-background transition-opacity duration-150 animate-in fade-in motion-reduce:animate-none motion-reduce:transition-none",
          stageHidden ? "shrink-0" : "min-h-0 flex-1",
          leaving && "opacity-0",
        )}
      >
        {!stageHidden && (
          <div className="relative flex min-h-0 flex-1 flex-col">
            {mode === "shares" && (
              <>
                {heading}
                <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <ScreenShareStage
                      shares={screenShares}
                      featuredId={featuredId}
                      featuredQuality={featuredQuality}
                      onSelectShare={setSelectedShareId}
                      liveShares={liveShares}
                      watchingIdentities={watchingIdentities}
                      onWatchShare={onWatchShare}
                      onStopWatchingShare={onStopWatchingShare}
                      screenShareVolumes={screenShareVolumes}
                      onSetScreenShareVolume={onSetScreenShareVolume}
                    />
                  </div>
                  {showsStrip && (
                    <ParticipantStrip
                      tiles={tiles}
                      micEnabled={micEnabled}
                      deafen={deafen}
                      volumes={volumes}
                      screenShareVolumes={screenShareVolumes}
                      mutedParticipants={mutedParticipants}
                      deafenedParticipants={deafenedParticipants}
                      qualities={qualities}
                      streamingIdentities={streamingIdentities}
                      onSetVolume={onSetVolume}
                      onSetScreenShareVolume={onSetScreenShareVolume}
                      onToggleLocalMute={onToggleLocalMute}
                      onToggleLocalScreenShareMute={onToggleLocalScreenShareMute}
                    />
                  )}
                </div>
              </>
            )}

            {mode !== "shares" && (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div className="flex min-h-full flex-col items-center justify-center gap-4 p-3 sm:p-6">
                  {heading}
                  {mode === "joining" && <VoiceStageJoining />}
                  {mode === "join-failed" && joinFailure != null && (
                    <VoiceStageNotice
                      role="alert"
                      title={joinFailure.title}
                      detail={joinFailure.detail}
                      actionLabel="Tentar de novo"
                      onAction={onRetryJoin}
                      secondaryLabel={LISTEN_ONLY_LABEL}
                      onSecondaryAction={onJoinListenOnly}
                      mascot="sad"
                      onClose={onLeave}
                    />
                  )}
                  {mode === "exit-notice" && exitNoticeReason !== null && (
                    <VoiceStageNotice
                      role="status"
                      title={exitNoticeTextFor(exitNoticeReason)}
                      actionLabel="Entrar de novo"
                      onAction={onReturn}
                      onClose={onLeave}
                    />
                  )}
                  {mode === "tiles" &&
                    !spotlight &&
                    isMobile &&
                    (cameraOn || tiles.some((tile) => tile.cameraOn)) && (
                      <CameraStage
                        participants={stageParticipants}
                        cameraOn={cameraOn}
                        onPrioritizeCamera={onPrioritizeCamera ?? (() => undefined)}
                        menuActions={{
                          onSetVolume,
                          onSetScreenShareVolume,
                          onToggleLocalMute,
                          onToggleLocalScreenShareMute,
                        }}
                      />
                    )}
                  {mode === "tiles" &&
                    !spotlight &&
                    !(isMobile && (cameraOn || tiles.some((tile) => tile.cameraOn))) && (
                      <div
                        data-wide={isWideStageGrid(tiles.length)}
                        data-reconnecting={isReconnecting}
                        className={cn(
                          "group/stage grid w-full gap-3 transition-opacity duration-150 motion-reduce:transition-none",
                          stageGridClassFor(tiles.length),
                          isReconnecting && "opacity-50",
                        )}
                      >
                        {tiles.map(
                          (
                            { identity, name, username, isLocal, isAway: isTileAway, avatarURL },
                            index,
                          ) => (
                            <SpeakingParticipantTile
                              key={identity}
                              identity={identity}
                              name={name}
                              username={username}
                              avatarURL={avatarURL}
                              isLocal={isLocal}
                              isAway={isTileAway}
                              layoutClassName={stageTileClassFor(tiles.length, index)}
                              isMuted={isParticipantMuted({
                                identity,
                                isLocal,
                                micEnabled,
                                mutedParticipants,
                              })}
                              isDeafened={
                                (isLocal && deafen) || deafenedParticipants[identity] === true
                              }
                              isLocallyInaudible={isParticipantLocallyInaudible(
                                isLocal,
                                volumes[identity],
                              )}
                              quality={qualities[identity]}
                              liveShareName={liveShareNames.get(identity)}
                              isWatchPending={watchingIdentities.has(identity)}
                              volume={volumes[identity] ?? 1}
                              screenShareVolume={screenShareVolumes[identity] ?? 1}
                              isStreaming={screenShares.some(
                                (share) => share.identity === identity,
                              )}
                              onSetVolume={onSetVolume}
                              onSetScreenShareVolume={onSetScreenShareVolume}
                              onToggleLocalMute={onToggleLocalMute}
                              onToggleLocalScreenShareMute={onToggleLocalScreenShareMute}
                              onWatchShare={onWatchShare}
                              onStopWatchingShare={onStopWatchingShare}
                              onCameraActivate={openSpotlight}
                            />
                          ),
                        )}
                      </div>
                    )}
                  {mode === "tiles" && showsSoloHint && (
                    <p className="flex items-center justify-center gap-2 text-[15px] text-muted-foreground">
                      {!chatOpen && <Papo expression="listening" size={32} />}
                      {SOLO_HINT_TEXT}
                    </p>
                  )}
                </div>
              </div>
            )}

            {spotlight && spotlightParticipant && (
              <CameraSpotlight
                participant={spotlightParticipant}
                participants={stageParticipants}
                openerIdentity={spotlight.openerIdentity}
                onSelect={(participant) =>
                  setSpotlight((current) => (current ? { ...current, ...participant } : null))
                }
                onClose={() => setSpotlight(null)}
              />
            )}
            {localPreview && <LocalScreenPreview share={localPreview} />}
          </div>
        )}

        {showsStripReconnect && (
          <p className="flex shrink-0 items-center justify-center gap-1.5 px-4 pt-3 text-xs text-muted-foreground">
            <CallStatusLine headcount={null} reconnecting sessionStartedAt={null} />
          </p>
        )}

        {cameraMessage && (
          <output className="border-t border-border px-4 py-2 text-center text-xs text-muted-foreground">
            {cameraMessage}
          </output>
        )}
        {screenShareEnabled && screenShareEchoWarning && (
          <div
            role="status"
            className="flex shrink-0 items-center justify-center gap-2 bg-primary/10 px-4 py-2 text-xs font-normal text-foreground"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>{screenShareEchoWarning}</span>
          </div>
        )}
        {showHealth && (
          <div
            className={cn(
              "flex shrink-0 items-center justify-center gap-2 border-border bg-muted/40 px-4 py-2 text-xs text-muted-foreground",
              barEdgeClass,
            )}
          >
            <span>{healthMessage}</span>
            <Button size="sm" variant="secondary" onClick={() => onReduceLocalQuality?.()}>
              Mudar para Economia
            </Button>
          </div>
        )}

        {status === "away" && (
          <div className={cn(CONTROL_BAR_CLASS, barEdgeClass, "gap-3")}>
            <div role="status" className="min-w-0 text-center">
              <p className="text-sm font-medium text-foreground">{OWN_AWAY_TEXT}</p>
              {awayReason === "connection" && (
                <p className="text-xs text-muted-foreground">{exitNoticeTextFor("connection")}</p>
              )}
            </div>
            <Button className="h-11 md:h-9" onClick={onReturn}>
              Voltar
            </Button>
            {leaveButton}
          </div>
        )}

        {status !== "away" && status !== "idle" && (
          <div className={cn(CONTROL_BAR_CLASS, barEdgeClass)}>
            <CallControlButton
              label={micLabel}
              tone={micEnabled ? "neutral" : "alert"}
              disabled={!isConnected}
              onClick={onToggleMic}
            >
              {micEnabled ? <Mic /> : <MicOff />}
            </CallControlButton>

            <CallControlButton
              label={deafenLabel}
              tone={deafen ? "alert" : "neutral"}
              disabled={!isConnected}
              onClick={onToggleDeafen}
            >
              {deafen ? <HeadphoneOff /> : <Headphones />}
            </CallControlButton>

            <CallControlButton
              label={cameraOn ? "Desligar câmera" : "Ligar câmera"}
              tooltip={cameraAvailable ? undefined : "Câmera não disponível neste dispositivo"}
              tone={cameraOn ? "active" : "neutral"}
              disabled={!isConnected || !cameraAvailable}
              onClick={() => onToggleCamera?.()}
            >
              {cameraOn ? <VideoOff /> : <Video />}
            </CallControlButton>
            {cameraOn && (
              <CallControlButton
                label="Trocar câmera"
                tone="neutral"
                className="md:hidden"
                disabled={!isConnected}
                onClick={() => onSwitchCameraFacingMode?.()}
              >
                <SwitchCamera />
              </CallControlButton>
            )}
            {cameraOn && cameraDevices.length > 1 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hidden h-11 w-8 md:inline-flex"
                    aria-label="Selecionar câmera"
                  >
                    <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top">
                  <DropdownMenuRadioGroup
                    value={activeCameraDeviceId ?? ""}
                    onValueChange={(deviceId) => onSelectCameraDevice?.(deviceId)}
                  >
                    {cameraDevices.map((device) => (
                      <DropdownMenuRadioItem key={device.deviceId} value={device.deviceId}>
                        {device.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <CallControlButton
              label={shareLabel}
              tooltip={canShare ? shareLabel : SHARE_UNSUPPORTED_TEXT}
              tone={screenShareEnabled ? "active" : "neutral"}
              className={DESKTOP_ONLY_CLASS}
              disabled={!isConnected || !canShare}
              onClick={onToggleScreenShare}
            >
              {screenShareEnabled ? <MonitorX /> : <MonitorUp />}
            </CallControlButton>

            {miniWindowSupported && (
              <CallControlButton
                label={miniWindowLabel}
                tone={miniWindowOpen ? "active" : "neutral"}
                className={DESKTOP_ONLY_CLASS}
                disabled={!isConnected}
                onClick={onToggleMiniWindow}
              >
                <PictureInPicture2 />
              </CallControlButton>
            )}

            {hasScreenShares && (
              <CallControlButton
                label={stripLabel}
                tone={stripVisible ? "active" : "neutral"}
                onClick={toggleStrip}
              >
                <Users />
              </CallControlButton>
            )}

            {leaveButton}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
