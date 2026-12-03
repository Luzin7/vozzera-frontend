import { useRef, useState, type ReactElement } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isTextTruncated } from "@/lib/vozzera/text-truncation";

export function RoomRowTooltip({
  name,
  note,
  children,
}: Readonly<{ name: string; note?: string | undefined; children: ReactElement }>) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [nameCut, setNameCut] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setOpen(false);
      return;
    }

    const cut = isTextTruncated(
      triggerRef.current?.querySelector<HTMLElement>("[data-room-name]") ?? null,
    );
    setNameCut(cut);
    setOpen(cut || Boolean(note));
  };

  return (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger asChild ref={triggerRef}>
        {children}
      </TooltipTrigger>
      <TooltipContent side="right" className="max-w-64 break-words">
        {nameCut && <p className="font-semibold">{name}</p>}
        {note && <p>{note}</p>}
      </TooltipContent>
    </Tooltip>
  );
}
