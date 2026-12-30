import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { CameraTileVideo } from "@/components/vozzera/CameraTileVideo";
import { cameraVideoTriggerId } from "@/lib/vozzera/camera";
import { useCameraState } from "@/lib/vozzera/camera-store";

type SpotlightParticipant = {
  identity: string;
  name: string;
  username?: string | undefined;
  avatarURL?: string | undefined;
};

type Props = {
  participant: SpotlightParticipant;
  participants: SpotlightParticipant[];
  openerIdentity: string;
  onSelect: (participant: SpotlightParticipant) => void;
  onClose: () => void;
};

function SpotlightVideo({ participant }: Readonly<{ participant: SpotlightParticipant }>) {
  const camera = useCameraState(participant.identity);
  if (!camera.on || !camera.track) {
    return (
      <ProfileAvatar
        username={participant.username ?? participant.name}
        avatarURL={participant.avatarURL}
        className="h-24 w-24 rounded-[calc(var(--radius-panel)-0.5rem)] text-2xl"
      />
    );
  }
  return (
    <div className="relative aspect-video max-h-full w-full max-w-6xl overflow-hidden rounded-panel">
      <CameraTileVideo
        identity={participant.identity}
        name={participant.name}
        camera={camera}
        objectFit="contain"
        className="cursor-default"
      />
    </div>
  );
}

function SpotlightThumbnail({ participant }: Readonly<{ participant: SpotlightParticipant }>) {
  const camera = useCameraState(participant.identity);
  if (camera.on && camera.track) {
    return (
      <CameraTileVideo
        identity={participant.identity}
        name={participant.name}
        camera={camera}
        className="cursor-pointer"
      />
    );
  }
  return (
    <ProfileAvatar
      username={participant.username ?? participant.name}
      avatarURL={participant.avatarURL}
      className="h-10 w-10 rounded-[calc(var(--radius-panel)-0.5rem)] text-xs"
    />
  );
}

export function CameraSpotlight({
  participant,
  participants,
  openerIdentity,
  onSelect,
  onClose,
}: Readonly<Props>) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open) return;
        onClose();
      }}
    >
      <DialogContent
        className="inset-0 left-0 top-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-3 [&>button:last-child]:hidden"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          window.requestAnimationFrame(() => {
            document.getElementById(cameraVideoTriggerId(openerIdentity))?.focus();
          });
        }}
      >
        <DialogTitle className="sr-only">Vídeo de {participant.name}</DialogTitle>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-panel border border-border bg-card">
          <SpotlightVideo participant={participant} />
          <span className="absolute bottom-3 left-3 z-20 rounded-[calc(var(--radius-panel)-0.75rem)] bg-background/80 px-2 py-1 text-sm text-foreground">
            {participant.name}
          </span>
          <Button
            variant="secondary"
            className="absolute right-3 top-3 z-20 h-11 min-w-11"
            onClick={onClose}
          >
            Voltar para a grade
          </Button>
        </div>
        <div className="mt-2 flex h-24 shrink-0 gap-2 overflow-x-auto">
          {participants
            .filter((item) => item.identity !== participant.identity)
            .map((item) => (
              <button
                key={item.identity}
                type="button"
                className="relative flex aspect-video h-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-panel border border-border bg-card text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onSelect(item)}
                title={`Ampliar vídeo de ${item.name}`}
              >
                <SpotlightThumbnail participant={item} />
                <span className="absolute bottom-1 left-1 z-20 max-w-[calc(100%-0.5rem)] truncate rounded-nested bg-background/80 px-1 text-xs">
                  {item.name}
                </span>
              </button>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
