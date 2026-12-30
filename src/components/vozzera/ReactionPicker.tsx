import { SmilePlus } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { QUICK_REACTION_EMOJIS } from "@/lib/vozzera/reactions";
import { cn } from "@/lib/utils";

type ReactionPickerProps = Readonly<{
  onSelect: (emoji: string) => void;
  onOpenChange?: (open: boolean) => void;
  triggerClassName?: string;
  align?: "start" | "center" | "end";
}>;

export function ReactionPicker({
  onSelect,
  onOpenChange,
  triggerClassName,
  align = "end",
}: ReactionPickerProps) {
  const [open, setOpen] = useState(false);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };

  const handleSelect = (emoji: string) => {
    handleOpenChange(false);
    onSelect(emoji);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          aria-label="Adicionar reação"
          className={cn(
            "h-7 w-7 p-0 text-muted-foreground hover:text-foreground [&_svg]:size-4",
            triggerClassName,
          )}
        >
          <SmilePlus />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side="top"
        sideOffset={6}
        className="w-auto p-1"
        aria-label="Escolher reação"
      >
        <div className="flex items-center gap-0.5">
          {QUICK_REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Reagir com ${emoji}`}
              onClick={() => handleSelect(emoji)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-base transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
