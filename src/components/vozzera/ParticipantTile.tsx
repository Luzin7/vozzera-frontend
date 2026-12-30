import { memo } from "react";
import { HeadphoneOff, MicOff, Video, VolumeX } from "lucide-react";

import { ConnectionQualityBadge } from "@/components/vozzera/ConnectionQualityBadge";
import { ParticipantMenu } from "@/components/vozzera/ParticipantMenu";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { LiveShareTileControls } from "@/components/vozzera/LiveShareControls";
import { CameraTileVideo } from "@/components/vozzera/CameraTileVideo";
import { AWAY_TOOLTIP_TEXT } from "@/lib/vozzera/away";
import { useCameraState } from "@/lib/vozzera/camera-store";
import { cn } from "@/lib/utils";

type ParticipantTileProps = {
  identity: string;
  name: string;
  username?: string | undefined;
  avatarURL?: string | undefined;
  isLocal: boolean;
  isAway: boolean;
  layoutClassName: string;
  isSpeaking: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  isLocallyInaudible: boolean;
  quality: string | undefined;
  liveShareName: string | undefined;
  isWatchPending: boolean;
  volume: number;
  screenShareVolume: number;
  isStreaming: boolean;
  onSetVolume: (identity: string, volume: number) => void;
  onSetScreenShareVolume: (identity: string, volume: number) => void;
  onToggleLocalMute: (identity: string) => void;
  onToggleLocalScreenShareMute: (identity: string) => void;
  onWatchShare: (identity: string) => void;
  onStopWatchingShare: (identity: string) => void;
  onCameraActivate?: (identity: string, trigger: HTMLButtonElement) => void;
};

const TILE_CLASS =
  "group/tile relative flex aspect-video w-full min-w-0 flex-col items-center justify-center gap-2 self-stretch rounded-panel border bg-card px-3 py-8 sm:gap-3";

const TILE_MENU_TRIGGER_CLASS =
  "group/volume absolute bottom-2 right-2 z-20 flex h-11 w-11 cursor-pointer items-center justify-center rounded-[calc(var(--radius-panel)-0.5rem)] bg-background/80 text-foreground transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none";

function ParticipantStatus({
  name,
  isLocal,
  cameraOn,
  showName,
  isMuted,
  isDeafened,
  isLocallyInaudible,
  quality,
}: Readonly<{
  name: string;
  isLocal: boolean;
  cameraOn: boolean;
  showName: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  isLocallyInaudible: boolean;
  quality: string | undefined;
}>) {
  return (
    <>
      {showName && <span className="truncate">{name}</span>}
      {cameraOn && (
        <Video
          aria-label={isLocal ? "Sua câmera está ligada" : `${name} está com a câmera ligada`}
          className="h-3.5 w-3.5 shrink-0 text-primary"
        />
      )}
      <ConnectionQualityBadge quality={quality} />
      {isMuted && (
        <MicOff aria-label="Mic mutado" className="h-3.5 w-3.5 shrink-0 text-destructive" />
      )}
      {isDeafened && (
        <HeadphoneOff
          aria-label={isLocal ? "Você está no mudo total" : `${name} está no mudo total`}
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
        />
      )}
      {isLocallyInaudible && (
        <VolumeX
          aria-label="Silenciado para você"
          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
        />
      )}
    </>
  );
}

const MENU_ANCHOR_CLASS =
  "pointer-events-none absolute left-2 top-2 h-0 w-0 group-even/tile:left-auto group-even/tile:right-2 lg:group-data-[wide=true]/stage:left-2 lg:group-data-[wide=true]/stage:right-auto";

const SPEAKING_CLASS =
  "border-primary ring-1 ring-inset ring-primary group-data-[reconnecting=true]/stage:border-border group-data-[reconnecting=true]/stage:ring-0";

const NAME_CLASS =
  "line-clamp-2 max-w-full break-words text-center text-base font-semibold text-foreground";
const AVATAR_CLASS =
  "h-14 w-14 shrink-0 rounded-[calc(var(--radius-panel)-0.5rem)] text-lg sm:h-16 sm:w-16 sm:text-xl";

export const ParticipantTile = memo(function ParticipantTile({
  identity,
  name,
  username,
  avatarURL,
  isLocal,
  isAway,
  layoutClassName,
  isSpeaking,
  isMuted,
  isDeafened,
  isLocallyInaudible,
  quality,
  liveShareName,
  isWatchPending,
  volume,
  screenShareVolume,
  isStreaming,
  onSetVolume,
  onSetScreenShareVolume,
  onToggleLocalMute,
  onToggleLocalScreenShareMute,
  onWatchShare,
  onStopWatchingShare,
  onCameraActivate,
}: Readonly<ParticipantTileProps>) {
  const camera = useCameraState(identity);
  const showsCamera = camera.on && camera.track !== null;
  const avatarName = username ?? name;

  if (isAway) {
    return (
      <article className={cn(TILE_CLASS, "border-border", layoutClassName)}>
        <div className="relative">
          <ProfileAvatar
            username={avatarName}
            avatarURL={avatarURL}
            className={cn(AVATAR_CLASS, "opacity-50")}
          />
          <span
            aria-hidden="true"
            className="absolute -right-3 -top-2 rounded-full bg-background px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground"
          >
            zzz
          </span>
        </div>
        <div className="flex max-w-full flex-col items-center gap-1">
          <span className={cn(NAME_CLASS, "text-muted-foreground")}>{name}</span>
          <span className="text-center text-sm text-muted-foreground">{AWAY_TOOLTIP_TEXT}</span>
        </div>
      </article>
    );
  }

  return (
    <article
      className={cn(
        TILE_CLASS,
        "transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none",
        isSpeaking ? SPEAKING_CLASS : "border-border",
        layoutClassName,
      )}
    >
      {showsCamera && (
        <CameraTileVideo
          identity={identity}
          name={name}
          camera={camera}
          {...(onCameraActivate ? { onActivate: onCameraActivate } : {})}
        />
      )}
      {liveShareName !== undefined && (
        <LiveShareTileControls
          identity={identity}
          name={liveShareName}
          pending={isWatchPending}
          onWatch={onWatchShare}
          onStopWatching={onStopWatchingShare}
        />
      )}
      {!showsCamera && (
        <ProfileAvatar username={avatarName} avatarURL={avatarURL} className={AVATAR_CLASS} />
      )}

      {!showsCamera && <span className={NAME_CLASS}>{name}</span>}

      {!isLocal && (
        <ParticipantMenu
          name={name}
          username={avatarName}
          volume={volume}
          screenShareVolume={screenShareVolume}
          locallyMuted={volume === 0}
          screenShareLocallyMuted={screenShareVolume === 0}
          isMuted={isMuted}
          isStreaming={isStreaming}
          identity={identity}
          onSetVolume={(next) => onSetVolume(identity, next)}
          onSetScreenShareVolume={(next) => onSetScreenShareVolume(identity, next)}
          onToggleLocalMute={() => onToggleLocalMute(identity)}
          onToggleLocalScreenShareMute={() => onToggleLocalScreenShareMute(identity)}
          triggerClassName={TILE_MENU_TRIGGER_CLASS}
          iconClassName="h-4 w-4 opacity-100"
          anchorClassName={MENU_ANCHOR_CLASS}
        />
      )}
      <div
        className={`absolute bottom-3 left-3 z-20 flex items-center gap-2 rounded-[calc(var(--radius-panel)-0.75rem)] bg-background/80 px-2 py-1 text-sm text-foreground ${isLocal ? "max-w-[calc(100%-1.5rem)]" : "max-w-[calc(100%-4.5rem)]"}`}
      >
        <ParticipantStatus
          name={name}
          isLocal={isLocal}
          cameraOn={camera.on}
          showName={showsCamera}
          isMuted={isMuted}
          isDeafened={isDeafened}
          isLocallyInaudible={isLocallyInaudible}
          quality={quality}
        />
      </div>
      {isSpeaking && <span className="sr-only">{`${name} está falando`}</span>}
    </article>
  );
});
