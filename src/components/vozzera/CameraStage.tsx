import { Camera, SwitchCamera, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CameraTileVideo } from "@/components/vozzera/CameraTileVideo";
import { ParticipantMenu } from "@/components/vozzera/ParticipantMenu";
import { avatarColorClass, initials } from "@/lib/vozzera/avatar";
import { nextStageSelection } from "@/lib/vozzera/camera";
import { CAMERA_SWITCH_TEXT } from "@/lib/vozzera/camera-errors";
import { useCameraState } from "@/lib/vozzera/camera-store";
import { useSpeakingIdentities } from "@/lib/vozzera/speaking-store";

type StageParticipant = {
  identity: string;
  name: string;
  isLocal: boolean;
  isAway: boolean;
  cameraOn: boolean;
  isMuted: boolean;
  isStreaming: boolean;
  volume: number;
  screenShareVolume: number;
};

type StageMenuActions = {
  onSetVolume: (identity: string, volume: number) => void;
  onSetScreenShareVolume: (identity: string, volume: number) => void;
  onToggleLocalMute: (identity: string) => void;
  onToggleLocalScreenShareMute: (identity: string) => void;
};

function StageParticipantMenu({
  participant,
  actions,
  triggerClassName,
}: Readonly<{
  participant: StageParticipant;
  actions: StageMenuActions;
  triggerClassName: string;
}>) {
  if (participant.isLocal || participant.isAway) return null;
  return (
    <ParticipantMenu
      name={participant.name}
      volume={participant.volume}
      screenShareVolume={participant.screenShareVolume}
      locallyMuted={participant.volume === 0}
      screenShareLocallyMuted={participant.screenShareVolume === 0}
      isMuted={participant.isMuted}
      isStreaming={participant.isStreaming}
      identity={participant.identity}
      onSetVolume={(volume) => actions.onSetVolume(participant.identity, volume)}
      onSetScreenShareVolume={(volume) =>
        actions.onSetScreenShareVolume(participant.identity, volume)
      }
      onToggleLocalMute={() => actions.onToggleLocalMute(participant.identity)}
      onToggleLocalScreenShareMute={() =>
        actions.onToggleLocalScreenShareMute(participant.identity)
      }
      triggerClassName={triggerClassName}
      iconClassName="h-4 w-4 opacity-100"
    />
  );
}

function StageSurface({ participant }: Readonly<{ participant: StageParticipant }>) {
  const camera = useCameraState(participant.identity);
  if (camera.on && camera.track) {
    return (
      <CameraTileVideo
        identity={participant.identity}
        name={participant.name}
        camera={camera}
        className="relative h-full w-full cursor-default"
      />
    );
  }
  return (
    <div
      className={`flex h-20 w-20 items-center justify-center rounded-full font-mono text-xl font-semibold ${avatarColorClass(participant.name)}`}
    >
      {initials(participant.name)}
    </div>
  );
}

function RailParticipant({
  participant,
  selected,
  onSelect,
  actions,
}: Readonly<{
  participant: StageParticipant;
  selected: boolean;
  onSelect: () => void;
  actions: StageMenuActions;
}>) {
  const camera = useCameraState(participant.identity);
  return (
    <div
      className={`relative flex h-20 aspect-video shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border bg-card ${selected ? "border-primary" : "border-border"}`}
    >
      <button
        type="button"
        className="absolute inset-0 flex cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Selecionar ${participant.name} no palco`}
      >
        {camera.on && camera.track ? (
          <CameraTileVideo
            identity={participant.identity}
            name={participant.name}
            camera={camera}
            className="relative h-full w-full cursor-pointer"
          />
        ) : (
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-full font-mono text-xs font-semibold ${avatarColorClass(participant.name)}`}
          >
            {initials(participant.name)}
          </span>
        )}
      </button>
      <span className="absolute bottom-1 left-1 z-20 max-w-[calc(100%-0.5rem)] truncate rounded bg-background/80 px-1 text-xs">
        {participant.name}
      </span>
      {participant.cameraOn && (
        <Video
          aria-label={
            participant.isLocal
              ? "Sua câmera está ligada"
              : `${participant.name} está com a câmera ligada`
          }
          className="absolute right-1 top-1 z-20 h-4 w-4 rounded bg-background/80 p-0.5 text-primary"
        />
      )}
      <StageParticipantMenu
        participant={participant}
        actions={actions}
        triggerClassName="group/volume absolute bottom-1 right-1 z-30 flex h-11 w-11 cursor-pointer items-center justify-center rounded-md bg-background/80 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </div>
  );
}

export function CameraStage({
  participants,
  cameraOn,
  onSwitchCamera,
  menuActions,
}: Readonly<{
  participants: StageParticipant[];
  cameraOn: boolean;
  onSwitchCamera: () => void;
  menuActions: StageMenuActions;
}>) {
  const [selectedIdentity, setSelectedIdentity] = useState<string | null>(() =>
    nextStageSelection({ identity: null, cameraOn: false }, null, participants),
  );
  const previousSelectionRef = useRef({ identity: selectedIdentity, cameraOn: false });
  const pinnedIdentityRef = useRef<string | null>(null);
  const speakingIdentities = useSpeakingIdentities();
  const speakingIdentity =
    participants.find(
      (participant) => !participant.isLocal && speakingIdentities.has(participant.identity),
    )?.identity ??
    participants.find((participant) => speakingIdentities.has(participant.identity))?.identity ??
    null;
  const selected =
    participants.find((participant) => participant.identity === selectedIdentity) ??
    participants[0];

  useEffect(() => {
    const nextIdentity = nextStageSelection(
      previousSelectionRef.current,
      selectedIdentity,
      participants,
      {
        pinned: pinnedIdentityRef.current === selectedIdentity,
        speakingIdentity,
      },
    );
    previousSelectionRef.current = {
      identity: selectedIdentity,
      cameraOn: selected?.cameraOn ?? false,
    };
    if (nextIdentity === selectedIdentity) return;
    pinnedIdentityRef.current = null;
    setSelectedIdentity(nextIdentity);
  }, [participants, selected, selectedIdentity, speakingIdentity]);

  if (!selected) return null;

  return (
    <div className="flex min-h-0 shrink-0 flex-col">
      <div className="relative mx-3 mt-3 flex aspect-[4/3] max-h-[38dvh] items-center justify-center overflow-hidden rounded-xl border border-border bg-card">
        <StageSurface participant={selected} />
        <span className="absolute bottom-2 left-2 z-20 flex items-center gap-1 rounded bg-background/80 px-2 py-1 text-xs">
          {selected.name}
          {selected.cameraOn && (
            <Video
              aria-label={
                selected.isLocal
                  ? "Sua câmera está ligada"
                  : `${selected.name} está com a câmera ligada`
              }
              className="h-3.5 w-3.5 text-primary"
            />
          )}
        </span>
        <StageParticipantMenu
          participant={selected}
          actions={menuActions}
          triggerClassName="group/volume absolute bottom-2 right-2 z-30 flex h-11 w-11 cursor-pointer items-center justify-center rounded-md bg-background/80 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {cameraOn && (
          <Button
            size="icon"
            variant="secondary"
            className="absolute right-2 top-2 z-20 h-11 w-11"
            onClick={onSwitchCamera}
            title={CAMERA_SWITCH_TEXT}
          >
            <SwitchCamera className="h-4 w-4" />
            <span className="sr-only">{CAMERA_SWITCH_TEXT}</span>
          </Button>
        )}
        {!cameraOn && selected.isLocal && (
          <Camera className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <div className="flex h-24 shrink-0 gap-2 overflow-x-auto px-3 py-2">
        {participants
          .filter((participant) => participant.identity !== selected.identity)
          .map((participant) => (
            <RailParticipant
              key={participant.identity}
              participant={participant}
              selected={participant.identity === selected.identity}
              onSelect={() => {
                pinnedIdentityRef.current = participant.identity;
                setSelectedIdentity(participant.identity);
              }}
              actions={menuActions}
            />
          ))}
      </div>
    </div>
  );
}
