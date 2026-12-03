import { VideoOff } from "lucide-react";

export function CameraPrivacyNotice({
  cameraOn,
  onDisable,
}: Readonly<{ cameraOn: boolean; onDisable: () => void }>) {
  if (!cameraOn) return null;
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted px-4 py-2 text-sm">
      <span>Câmera ligada</span>
      <button
        type="button"
        className="flex min-h-11 items-center gap-2 rounded-md px-2 text-foreground hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={onDisable}
      >
        <VideoOff className="h-4 w-4" aria-hidden="true" />
        Desligar câmera
      </button>
    </div>
  );
}
