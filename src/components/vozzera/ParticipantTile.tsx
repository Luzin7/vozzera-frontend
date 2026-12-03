import { memo } from "react";
import { HeadphoneOff, MicOff, VolumeX } from "lucide-react";

import { ConnectionQualityBadge } from "@/components/vozzera/ConnectionQualityBadge";
import { ParticipantMenu } from "@/components/vozzera/ParticipantMenu";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { LiveShareTileControls } from "@/components/vozzera/LiveShareControls";
import { AWAY_TOOLTIP_TEXT } from "@/lib/vozzera/away";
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
};

const TILE_CLASS =
  "group/tile relative flex aspect-video w-full min-w-0 flex-col items-center justify-center gap-2 self-stretch rounded-xl border bg-card px-3 py-8 sm:gap-3";

const TILE_MENU_TRIGGER_CLASS =
  "group/volume absolute inset-0 cursor-pointer rounded-xl transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none";

const MENU_ANCHOR_CLASS =
  "pointer-events-none absolute left-2 top-2 h-0 w-0 group-even/tile:left-auto group-even/tile:right-2 lg:group-data-[wide=true]/stage:left-2 lg:group-data-[wide=true]/stage:right-auto";

const SPEAKING_CLASS =
  "border-primary ring-1 ring-inset ring-primary group-data-[reconnecting=true]/stage:border-border group-data-[reconnecting=true]/stage:ring-0";

const AVATAR_CLASS = "h-14 w-14 shrink-0 rounded-2xl text-lg sm:h-16 sm:w-16 sm:text-xl";
const NAME_CLASS =
  "line-clamp-2 max-w-full break-words text-center text-base font-semibold text-foreground";
const STATUS_ROW_CLASS = "absolute bottom-3 left-3 flex h-5 items-center gap-2";
const STATUS_ICON_CLASS = "h-4 w-4 shrink-0";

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
}: Readonly<ParticipantTileProps>) {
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
          iconClassName="absolute bottom-3 right-3 h-5 w-5"
          anchorClassName={MENU_ANCHOR_CLASS}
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
      <ProfileAvatar username={avatarName} avatarURL={avatarURL} className={AVATAR_CLASS} />

      <span className={NAME_CLASS}>{name}</span>
      <div className={STATUS_ROW_CLASS}>
        <ConnectionQualityBadge quality={quality} />
        {isMuted && (
          <MicOff aria-label="Mic mutado" className={cn(STATUS_ICON_CLASS, "text-destructive")} />
        )}
        {isDeafened && (
          <HeadphoneOff
            aria-label={isLocal ? "Você está no mudo total" : `${name} está no mudo total`}
            className={cn(STATUS_ICON_CLASS, "text-muted-foreground")}
          />
        )}
        {isLocallyInaudible && (
          <VolumeX
            aria-label="Silenciado para você"
            className={cn(STATUS_ICON_CLASS, "text-muted-foreground")}
          />
        )}
      </div>
      {isSpeaking && <span className="sr-only">{`${name} está falando`}</span>}
    </article>
  );
});
