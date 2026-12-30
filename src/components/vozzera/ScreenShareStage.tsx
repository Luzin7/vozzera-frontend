import { Eye, EyeOff, Maximize2, Minimize2, MonitorUp, Volume2, VolumeX } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { participantConnectionWarningFor } from "@/lib/vozzera/voice";
import { LiveShareStageControls } from "@/components/vozzera/LiveShareControls";
import type { LiveShare, WatchIntents } from "@/lib/vozzera/screen-share-watch";
import type { ScreenShare } from "@/lib/vozzera/use-screen-share";

function FeaturedVideo({
  share,
  networkWarning,
  volume,
  onSetVolume,
}: Readonly<{
  share: ScreenShare;
  networkWarning: string | null;
  volume: number;
  onSetVolume: (volume: number) => void;
}>) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    share.track.attach(video);

    return () => {
      share.track.detach();
    };
  }, [share]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };

    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    const container = containerRef.current;

    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }

    if (container) void container.requestFullscreen();
  };

  return (
    <div
      ref={containerRef}
      className="group relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black"
    >
      <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-contain" />
      <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
        {share.name}
      </span>

      {networkWarning && (
        <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded bg-brand/90 px-2 py-0.5 text-xs text-brand-ink">
          {networkWarning}
        </span>
      )}

      <div className="absolute bottom-2 right-2 z-10">
        <button
          type="button"
          onClick={() => setVolumeOpen((open) => !open)}
          className="flex h-11 w-11 items-center justify-center rounded-control bg-black/60 text-white hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white/80"
          aria-label="Volume da live"
          aria-expanded={volumeOpen}
        >
          {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        {volumeOpen && (
          <div className="absolute bottom-12 right-0 flex w-44 items-center gap-3 rounded-panel border border-border bg-popover p-3 text-popover-foreground shadow-lg">
            <input
              type="range"
              value={volume}
              min={0}
              max={2}
              step={0.05}
              aria-label="Volume da live"
              onChange={(event) => onSetVolume(Number(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Escape") setVolumeOpen(false);
              }}
              style={{
                background: `linear-gradient(to right, var(--primary) ${Math.min(100, Math.max(0, volume * 50))}%, var(--muted) 0)`,
              }}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-primary/20 accent-primary [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary"
            />
            <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
              {Math.round(volume * 100)}%
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={toggleFullscreen}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-control bg-black/60 text-white opacity-100 transition-opacity hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white/80 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        aria-label={isFullscreen ? "Sair da tela cheia" : "Ver em tela cheia"}
      >
        {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
    </div>
  );
}

const MemoizedFeaturedVideo = memo(FeaturedVideo);

export const LocalScreenPreview = memo(function LocalScreenPreview({
  share,
}: Readonly<{ share: ScreenShare }>) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || hidden) return;

    share.track.attach(video);

    return () => {
      share.track.detach();
    };
  }, [share, hidden]);

  if (hidden) {
    return (
      <div className="absolute bottom-3 right-3 z-10">
        <Button size="sm" variant="secondary" onClick={() => setHidden(false)}>
          <Eye className="h-3.5 w-3.5" />
          Mostrar prévia
        </Button>
      </div>
    );
  }

  return (
    <div className="group absolute bottom-3 right-3 z-10 w-40 overflow-hidden rounded-panel border border-border bg-black shadow-lg sm:w-56">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="aspect-video w-full object-contain"
      />
      <Button
        size="icon"
        variant="secondary"
        className="absolute right-1 top-1 h-7 w-7 bg-black/60 text-white hover:bg-black/80"
        onClick={() => setHidden(true)}
        aria-label="Ocultar prévia"
      >
        <EyeOff className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
});

export const ScreenShareStage = memo(function ScreenShareStage({
  shares,
  featuredId,
  featuredQuality,
  liveShares,
  watchingIdentities,
  onSelectShare,
  onWatchShare,
  onStopWatchingShare,
  screenShareVolumes,
  onSetScreenShareVolume,
}: Readonly<{
  shares: ScreenShare[];
  featuredId: string | null;
  featuredQuality: string | undefined;
  liveShares: LiveShare[];
  watchingIdentities: WatchIntents;
  onSelectShare: (shareId: string) => void;
  onWatchShare: (identity: string) => void;
  onStopWatchingShare: (identity: string) => void;
  screenShareVolumes: Record<string, number>;
  onSetScreenShareVolume: (identity: string, volume: number) => void;
}>) {
  const arrivedIdentities = useMemo(() => new Set(shares.map((share) => share.identity)), [shares]);

  if (shares.length === 0) return null;

  const featured = shares.find((share) => share.id === featuredId);
  const networkWarning = featured
    ? participantConnectionWarningFor(featuredQuality, featured.name)
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      {featured && (
        <MemoizedFeaturedVideo
          key={featured.id}
          share={featured}
          networkWarning={networkWarning}
          volume={screenShareVolumes[featured.identity] ?? 1}
          onSetVolume={(volume) => onSetScreenShareVolume(featured.identity, volume)}
        />
      )}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-t border-border bg-muted/30 px-3 py-2">
        {shares.length > 1 &&
          shares.map((share) => {
            const isActive = share.id === featuredId;
            return (
              <Button
                key={share.id}
                size="sm"
                variant={isActive ? "default" : "secondary"}
                onClick={() => onSelectShare(share.id)}
                aria-pressed={isActive}
                className="shrink-0"
              >
                <MonitorUp className="h-3.5 w-3.5" />
                {share.name}
              </Button>
            );
          })}
        <LiveShareStageControls
          featured={featured}
          liveShares={liveShares}
          watchingIdentities={watchingIdentities}
          arrivedIdentities={arrivedIdentities}
          onWatch={onWatchShare}
          onStopWatching={onStopWatchingShare}
        />
      </div>
    </div>
  );
});
