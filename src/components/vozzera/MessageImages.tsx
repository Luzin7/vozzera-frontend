import { useRef, useState } from "react";

import { ImageViewer } from "@/components/vozzera/ImageViewer";
import { MessageImage } from "@/components/vozzera/MessageImage";
import type { ChatAttachment } from "@/lib/vozzera/types";

export function MessageImages({ attachments }: Readonly<{ attachments: ChatAttachment[] }>) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewedIndex, setViewedIndex] = useState(0);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const openViewer = (index: number, thumbnail: HTMLButtonElement) => {
    openerRef.current = thumbnail;
    setViewedIndex(index);
    setViewerOpen(true);
  };

  return (
    <>
      {attachments.map((attachment, index) => (
        <MessageImage
          key={attachment.id}
          attachment={attachment}
          onOpen={(thumbnail) => openViewer(index, thumbnail)}
        />
      ))}
      <ImageViewer
        attachments={attachments}
        index={viewedIndex}
        open={viewerOpen}
        onIndexChange={setViewedIndex}
        onOpenChange={setViewerOpen}
        onRestoreFocus={() => openerRef.current?.focus()}
      />
    </>
  );
}
