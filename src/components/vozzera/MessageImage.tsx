import { useAttachmentImage } from "@/lib/vozzera/use-attachment-image";
import type { ChatAttachment } from "@/lib/vozzera/types";

type MessageImageProps = Readonly<{
  attachment: ChatAttachment;
  onOpen: (thumbnail: HTMLButtonElement) => void;
}>;

export function ImageUnavailableNotice() {
  return (
    <p className="rounded-nested border border-border bg-muted px-4 py-3 text-sm">
      Imagem indisponível.
    </p>
  );
}

export function MessageImage({ attachment, onOpen }: MessageImageProps) {
  const image = useAttachmentImage(attachment);

  if (image.failed) return <ImageUnavailableNotice />;

  return (
    <button
      type="button"
      aria-label="Ver imagem"
      className="inline-block max-w-full cursor-zoom-in rounded-nested focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      onClick={(event) => onOpen(event.currentTarget)}
    >
      <img
        key={image.version}
        src={image.url}
        alt="Imagem anexada"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="max-h-64 max-w-full rounded-nested object-contain"
        onLoad={image.handleLoad}
        onError={image.handleError}
      />
    </button>
  );
}
