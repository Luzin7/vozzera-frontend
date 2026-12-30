import { X } from "lucide-react";
import { useRef, useState, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileCard } from "@/components/vozzera/ProfileCard";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { API_BASE } from "@/lib/vozzera/api";
import { useDMAction } from "@/lib/vozzera/use-dm-action";
import { useUserProfile } from "@/lib/vozzera/use-user-profile";

type Props = {
  userId: string;
  username: string;
  displayName?: string | undefined;
  pointerOnly?: boolean;
  children: ReactNode;
  className?: string;
};

const TRIGGER_CLASS =
  "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const CARD_POPOVER_CLASS =
  "max-h-(--radix-popover-content-available-height) w-72 overflow-y-auto rounded-panel p-0";

const CARD_SHEET_CLASS =
  "max-h-[85dvh] gap-0 overflow-y-auto rounded-t-dialog bg-popover p-0 pb-[env(safe-area-inset-bottom)] text-popover-foreground [&>button]:hidden";

type AnchoredProps = {
  userId: string;
  username: string;
  displayName?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorRef: RefObject<HTMLElement | null>;
  focusReturnRef: RefObject<HTMLElement | null>;
};

type ContentProps = {
  userId: string;
  username: string;
  onClose?: (() => void) | undefined;
};

type SheetCardProps = ContentProps & {
  name: string;
  onCloseAutoFocus?: ((event: Event) => void) | undefined;
};

type LoaderProps = ContentProps & { onRetry: () => void };

type Side = "top" | "bottom";

function sideWithMoreRoom(trigger: HTMLElement | null): Side {
  if (!trigger) return "bottom";
  const { top, height } = trigger.getBoundingClientRect();
  if (top + height / 2 > window.innerHeight / 2) return "top";
  return "bottom";
}

function ProfileCardSkeleton() {
  return (
    <div role="status" className="mt-3 space-y-2">
      <span className="sr-only">Carregando perfil...</span>
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}

function ProfileCardError({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div role="alert" className="mt-3 space-y-2">
      <p className="text-sm text-destructive">Não foi possível carregar o perfil.</p>
      <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}

function ProfileCardLoader({ userId, username, onRetry, onClose }: Readonly<LoaderProps>) {
  const { profile, error } = useUserProfile(userId, true);
  const dmAction = useDMAction();
  const canMessage = Boolean(
    dmAction && dmAction.currentUserId && dmAction.currentUserId !== userId,
  );
  const sendMessage = dmAction
    ? () => {
        onClose?.();
        dmAction.onOpenDM(userId);
      }
    : undefined;
  return (
    <ProfileCard
      username={profile?.username || username}
      displayName={profile?.display_name ?? ""}
      statusText={profile?.status_text ?? ""}
      bio={profile?.bio ?? ""}
      avatarSrc={profile?.avatar_url ? `${API_BASE}${profile.avatar_url}` : ""}
      canMessage={canMessage}
      onSendMessage={sendMessage}
    >
      {!profile && !error && <ProfileCardSkeleton />}
      {error && <ProfileCardError onRetry={onRetry} />}
    </ProfileCard>
  );
}

function ProfileCardContent({ userId, username, onClose }: Readonly<ContentProps>) {
  const [attempt, setAttempt] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const retry = () => {
    setAttempt((current) => current + 1);
    cardRef.current?.focus();
  };
  return (
    <div ref={cardRef} tabIndex={-1} className="outline-none">
      <ProfileCardLoader
        key={attempt}
        userId={userId}
        username={username}
        onRetry={retry}
        onClose={onClose}
      />
    </div>
  );
}

function ProfileCardSheetContent({
  userId,
  username,
  name,
  onClose,
  onCloseAutoFocus,
}: Readonly<SheetCardProps>) {
  return (
    <SheetContent
      side="bottom"
      aria-describedby={undefined}
      className={CARD_SHEET_CLASS}
      {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})}
    >
      <SheetTitle className="sr-only">Perfil de {name}</SheetTitle>
      <div className="relative">
        <ProfileCardContent userId={userId} username={username} onClose={onClose} />
        <SheetClose asChild>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            aria-label="Fechar"
            className="absolute right-2 top-1.5 h-11 w-11 rounded-full"
          >
            <X />
          </Button>
        </SheetClose>
      </div>
    </SheetContent>
  );
}

export function AnchoredProfileCard({
  userId,
  username,
  displayName,
  open,
  onOpenChange,
  anchorRef,
  focusReturnRef,
}: Readonly<AnchoredProps>) {
  const isMobile = useIsMobile();
  const dismissedOutsideRef = useRef(false);
  const returnFocus = (event: Event) => {
    event.preventDefault();
    focusReturnRef.current?.focus();
  };
  const returnFocusUnlessDismissedOutside = (event: Event) => {
    const dismissedOutside = dismissedOutsideRef.current;
    dismissedOutsideRef.current = false;
    if (dismissedOutside) return;
    returnFocus(event);
  };
  if (isMobile)
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <ProfileCardSheetContent
          userId={userId}
          username={username}
          name={displayName || username}
          onClose={() => onOpenChange(false)}
          onCloseAutoFocus={returnFocus}
        />
      </Sheet>
    );
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={anchorRef} />
      <PopoverContent
        side="right"
        align="start"
        collisionPadding={12}
        className={CARD_POPOVER_CLASS}
        onInteractOutside={() => {
          dismissedOutsideRef.current = true;
        }}
        onCloseAutoFocus={returnFocusUnlessDismissedOutside}
      >
        <ProfileCardContent
          userId={userId}
          username={username}
          onClose={() => onOpenChange(false)}
        />
      </PopoverContent>
    </Popover>
  );
}

export function ProfileCardTrigger({
  userId,
  username,
  displayName,
  pointerOnly = false,
  children,
  className,
}: Readonly<Props>) {
  const name = displayName || username;
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<Side>("bottom");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isMobile = useIsMobile();
  const changeOpen = (next: boolean) => {
    if (next) setSide(sideWithMoreRoom(triggerRef.current));
    setOpen(next);
  };
  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      tabIndex={pointerOnly ? -1 : undefined}
      className={cn(TRIGGER_CLASS, className)}
      aria-label={`Ver perfil de ${name}`}
    >
      {children}
    </button>
  );
  if (isMobile)
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <ProfileCardSheetContent
          userId={userId}
          username={username}
          name={name}
          onClose={() => setOpen(false)}
        />
      </Sheet>
    );
  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        side={side}
        align="start"
        collisionPadding={12}
        className={CARD_POPOVER_CLASS}
      >
        <ProfileCardContent userId={userId} username={username} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
