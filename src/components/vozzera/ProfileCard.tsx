import { MessageSquare } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { avatarColorClass, initials } from "@/lib/vozzera/avatar";

type AvatarProps = { src: string; username: string; alt?: string; className?: string };

export function ProfileCardAvatar({ src, username, alt = "", className }: Readonly<AvatarProps>) {
  const [failedSrc, setFailedSrc] = useState("");
  const shape = cn("h-14 w-14 shrink-0 rounded-2xl", className);
  if (src && src !== failedSrc)
    return (
      <img
        src={src}
        alt={alt}
        className={cn(shape, "object-cover")}
        onError={() => setFailedSrc(src)}
      />
    );
  return (
    <div
      className={cn(
        shape,
        "flex items-center justify-center font-semibold",
        avatarColorClass(username),
      )}
    >
      {initials(username)}
    </div>
  );
}

type Props = {
  username: string;
  displayName?: string;
  statusText?: string;
  bio?: string;
  avatarSrc?: string;
  canMessage?: boolean;
  onSendMessage?: (() => void) | undefined;
  children?: ReactNode;
};

export function ProfileCard({
  username,
  displayName = "",
  statusText = "",
  bio = "",
  avatarSrc = "",
  canMessage = false,
  onSendMessage,
  children,
}: Readonly<Props>) {
  return (
    <div className="text-left">
      <div className="h-14 bg-muted">
        <div data-profile-cover className={cn("h-full opacity-40", avatarColorClass(username))} />
      </div>
      <div className="px-4 pb-4">
        <ProfileCardAvatar
          src={avatarSrc}
          username={username}
          className="relative -mt-7 border-4 border-popover"
        />
        <p className="mt-2 break-words font-semibold leading-snug">{displayName || username}</p>
        <p className="break-words text-sm text-muted-foreground">@{username}</p>
        {children}
        {statusText && (
          <p className="mt-3 w-fit max-w-full break-words rounded-md bg-muted px-2 py-1 text-xs">
            {statusText}
          </p>
        )}
        {bio && <p className="mt-3 whitespace-pre-wrap break-words text-sm">{bio}</p>}
        {canMessage && onSendMessage && (
          <Button
            type="button"
            variant="secondary"
            className="mt-4 h-11 w-full gap-2 font-medium sm:h-9"
            onClick={onSendMessage}
          >
            <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            Enviar mensagem
          </Button>
        )}
      </div>
    </div>
  );
}
