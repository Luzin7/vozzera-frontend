import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type CallControlTone = "neutral" | "alert" | "active" | "danger";

type Props = {
  label: string;
  tooltip?: string | undefined;
  tone: CallControlTone;
  disabled?: boolean | undefined;
  className?: string | undefined;
  onClick: () => void;
  children: ReactNode;
};

const TONE_VARIANTS = {
  neutral: "secondary",
  alert: "secondary",
  active: "default",
  danger: "destructive",
} as const;

const TONE_CLASSES: Readonly<Record<CallControlTone, string>> = {
  neutral: "",
  alert: "bg-danger-soft text-danger shadow-none hover:bg-danger-soft/80",
  active: "bg-amber-soft text-amber hover:bg-amber-soft/80",
  danger: "",
};

export function CallControlButton({
  label,
  tooltip,
  tone,
  disabled,
  className,
  onClick,
  children,
}: Readonly<Props>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("inline-flex", className)}>
          <Button
            size="icon"
            variant={TONE_VARIANTS[tone]}
            className={cn("h-11 w-11 md:h-10 md:w-10 [&_svg]:size-5", TONE_CLASSES[tone])}
            onClick={onClick}
            disabled={disabled}
          >
            {children}
            <span className="sr-only">{label}</span>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{tooltip ?? label}</TooltipContent>
    </Tooltip>
  );
}
