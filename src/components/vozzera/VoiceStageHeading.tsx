import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { CallDuration } from "@/components/vozzera/CallDuration";
import { cn } from "@/lib/utils";

const RECONNECTING_TEXT = "Reconectando à chamada…";

type HeadingProps = {
  roomName: string;
  compact: boolean;
  children?: ReactNode;
};

type StatusLineProps = {
  headcount: string | null;
  reconnecting: boolean;
  sessionStartedAt: number | null;
};

function CallFacts({
  headcount,
  sessionStartedAt,
}: Readonly<Pick<StatusLineProps, "headcount" | "sessionStartedAt">>) {
  const showsSeparator = headcount !== null && sessionStartedAt !== null;

  return (
    <>
      {headcount !== null && <span className="truncate">{headcount}</span>}
      {showsSeparator && <span aria-hidden="true">·</span>}
      <CallDuration startedAt={sessionStartedAt} className="shrink-0 font-mono tabular-nums" />
    </>
  );
}

export function CallStatusLine({
  headcount,
  reconnecting,
  sessionStartedAt,
}: Readonly<StatusLineProps>) {
  return (
    <>
      <span
        role="status"
        aria-live="polite"
        className={
          reconnecting ? "inline-flex items-center gap-1.5 font-medium text-foreground" : "sr-only"
        }
      >
        {reconnecting && (
          <Loader2
            aria-hidden="true"
            className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
          />
        )}
        {reconnecting && RECONNECTING_TEXT}
      </span>
      {!reconnecting && <CallFacts headcount={headcount} sessionStartedAt={sessionStartedAt} />}
    </>
  );
}

export function VoiceStageHeading({ roomName, compact, children }: Readonly<HeadingProps>) {
  return (
    <header
      className={cn(
        "w-full min-w-0 shrink-0",
        compact ? "flex items-baseline gap-2 border-b border-border px-4 py-2" : "text-center",
      )}
    >
      <h2
        className={cn(
          "truncate font-semibold text-foreground",
          compact ? "shrink-0 max-w-[50%] text-base" : "text-lg",
        )}
      >
        {roomName}
      </h2>
      <p
        className={cn(
          "flex min-h-5 min-w-0 items-center gap-1.5 text-sm text-muted-foreground",
          !compact && "mt-0.5 justify-center",
        )}
      >
        {children}
      </p>
    </header>
  );
}
