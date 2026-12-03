import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ImageUnavailableNotice } from "@/components/vozzera/MessageImage";
import { stepImageIndex } from "@/lib/vozzera/image-viewer";
import type { ChatAttachment } from "@/lib/vozzera/types";
import { useAttachmentImage } from "@/lib/vozzera/use-attachment-image";

type ViewedImageProps = Readonly<{
  attachment: ChatAttachment;
}>;

type ImageViewerProps = Readonly<{
  attachments: ChatAttachment[];
  index: number;
  open: boolean;
  onIndexChange: (index: number) => void;
  onOpenChange: (open: boolean) => void;
  onRestoreFocus: () => void;
}>;

const STEP_BY_KEY: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

function ViewedImage({ attachment }: ViewedImageProps) {
  const image = useAttachmentImage(attachment);

  if (image.failed)
    return (
      <div className="pointer-events-none relative flex min-h-0 flex-1 items-center justify-center p-4">
        <div className="pointer-events-auto">
          <ImageUnavailableNotice />
        </div>
      </div>
    );

  return (
    <>
      <div className="pointer-events-none relative flex min-h-0 w-full flex-1 items-center justify-center px-2">
        {!image.loaded && (
          <Loader2
            role="status"
            aria-label="Carregando…"
            className="pointer-events-none absolute size-6 animate-spin text-muted-foreground motion-reduce:animate-none"
          />
        )}
        <img
          key={image.version}
          src={image.url}
          alt="Imagem anexada"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-auto max-h-full max-w-full object-contain"
          onLoad={image.handleLoad}
          onError={image.handleError}
        />
      </div>
      <div className="pointer-events-none relative flex justify-center p-2">
        <Button asChild variant="secondary" size="sm" className="pointer-events-auto">
          <a href={image.url} target="_blank" rel="noopener noreferrer">
            Abrir original
          </a>
        </Button>
      </div>
    </>
  );
}

export function ImageViewer({
  attachments,
  index,
  open,
  onIndexChange,
  onOpenChange,
  onRestoreFocus,
}: ImageViewerProps) {
  const attachment = attachments[index];

  if (!attachment) return null;

  const count = attachments.length;
  const step = (direction: number) => onIndexChange(stepImageIndex(index, direction, count));

  const stepOnArrowKey = (event: KeyboardEvent<HTMLElement>) => {
    const direction = STEP_BY_KEY[event.key];
    if (!direction) return;
    step(direction);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="flex h-dvh max-w-none flex-col gap-0 border-0 bg-transparent p-0 shadow-none motion-reduce:duration-0 data-[state=closed]:pointer-events-none sm:rounded-none [&>button:last-child]:hidden"
        onKeyDown={stepOnArrowKey}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onRestoreFocus();
        }}
      >
        <DialogTitle className="sr-only">Imagem anexada</DialogTitle>
        <DialogClose aria-hidden="true" tabIndex={-1} className="absolute inset-0 cursor-default" />
        <div className="pointer-events-none relative flex flex-row-reverse items-center gap-2 p-2">
          <DialogClose asChild>
            <Button
              variant="secondary"
              size="icon"
              aria-label="Fechar"
              className="pointer-events-auto"
            >
              <X />
            </Button>
          </DialogClose>
          {count > 1 && (
            <span className="pointer-events-auto mr-auto rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground tabular-nums">
              {index + 1}/{count}
            </span>
          )}
        </div>
        <ViewedImage key={attachment.id} attachment={attachment} />
        {index > 0 && (
          <div className="absolute left-2 top-1/2 -translate-y-1/2">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Imagem anterior"
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </Button>
          </div>
        )}
        {index < count - 1 && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Próxima imagem"
              onClick={() => step(1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
