import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FantasmaMascot } from "@/components/vozzera/FantasmaMascot";
import type { FantasmaVariant } from "@/components/vozzera/FantasmaMascot";

const JOINING_TEXT = "Entrando na chamada…";
const ACTION_CLASS = "h-11 rounded-[14px] md:h-9";

type NoticeProps = {
  role: "status" | "alert";
  title: string;
  detail?: string | undefined;
  actionLabel: string;
  onAction: (() => void) | undefined;
  secondaryLabel?: string | undefined;
  onSecondaryAction?: (() => void) | undefined;
  mascot?: "sad" | FantasmaVariant | undefined;
  onClose: () => void;
};

function resolveMascotVariant(mascot: "sad" | FantasmaVariant): FantasmaVariant {
  if (mascot === "sad") return "caiu";
  return mascot;
}

export function VoiceStageJoining() {
  return (
    <div role="status" className="flex flex-col items-center gap-3 text-sm text-ink2">
      <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />
      <span>{JOINING_TEXT}</span>
    </div>
  );
}

export function VoiceStageNotice({
  role,
  title,
  detail,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  mascot,
  onClose,
}: Readonly<NoticeProps>) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 rounded-[22px] bg-panel p-6 text-center shadow-card">
      {mascot !== undefined && <FantasmaMascot variant={resolveMascotVariant(mascot)} size={48} />}
      <div role={role} className="space-y-1">
        <p className="text-base font-medium text-ink1">{title}</p>
        {detail !== undefined && <p className="text-sm text-ink2">{detail}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onAction !== undefined && (
          <Button className={ACTION_CLASS} onClick={onAction}>
            {actionLabel}
          </Button>
        )}
        {onSecondaryAction !== undefined && (
          <Button variant="secondary" className={ACTION_CLASS} onClick={onSecondaryAction}>
            {secondaryLabel}
          </Button>
        )}
        <Button variant="ghost" className={ACTION_CLASS} onClick={onClose}>
          Fechar
        </Button>
      </div>
    </div>
  );
}
