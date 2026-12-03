import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Papo } from "@/components/vozzera/Papo";
import type { PapoExpression } from "@/components/vozzera/Papo";

const JOINING_TEXT = "Entrando na chamada…";
const ACTION_CLASS = "h-11 md:h-9";

type NoticeProps = {
  role: "status" | "alert";
  title: string;
  detail?: string | undefined;
  actionLabel: string;
  onAction: (() => void) | undefined;
  secondaryLabel?: string | undefined;
  onSecondaryAction?: (() => void) | undefined;
  mascot?: PapoExpression | undefined;
  onClose: () => void;
};

export function VoiceStageJoining() {
  return (
    <div role="status" className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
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
    <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
      {mascot !== undefined && <Papo expression={mascot} size={48} />}
      <div role={role} className="space-y-1">
        <p className="text-base font-semibold text-foreground">{title}</p>
        {detail !== undefined && <p className="text-sm text-muted-foreground">{detail}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onAction !== undefined && (
          <Button className={ACTION_CLASS} onClick={onAction}>
            {actionLabel}
          </Button>
        )}
        {onSecondaryAction !== undefined && (
          <Button variant="outline" className={ACTION_CLASS} onClick={onSecondaryAction}>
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
