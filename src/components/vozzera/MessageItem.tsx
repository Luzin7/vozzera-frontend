import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { ProfileCardTrigger } from "@/components/vozzera/ProfileCardTrigger";
import { ReactionPicker } from "@/components/vozzera/ReactionPicker";
import { ReplyPreviewContent } from "@/components/vozzera/ReplyPreviewContent";
import { cn } from "@/lib/utils";
import {
  editorKeyAction,
  formatEditedAt,
  formatMessageDateTime,
  formatMessageTime,
  wasEdited,
} from "@/lib/vozzera/message-display";
import { hasReacted, QUICK_REACTION_EMOJIS } from "@/lib/vozzera/reactions";
import type { ChatMessage } from "@/lib/vozzera/types";
import { Check, CornerUpLeft, MoreHorizontal, Pen, Reply, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { MessageImages } from "@/components/vozzera/MessageImages";
import { Markdown } from "@/components/vozzera/Markdown";

function EditedLabel({ message }: Readonly<{ message: ChatMessage }>) {
  if (!wasEdited(message)) return null;

  return (
    <span className="text-xs text-muted-foreground" title={formatEditedAt(message.updatedAt)}>
      (editado)
    </span>
  );
}

function MessageEditor({
  messageId,
  value,
  onChange,
  onSave,
  onCancel,
}: Readonly<{
  messageId: string;
  value: string;
  onChange: (content: string) => void;
  onSave: (messageId: string) => void;
  onCancel: () => void;
}>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  return (
    <div>
      <div className="flex gap-2">
        <Textarea
          ref={textareaRef}
          id={`message-edit-${messageId}`}
          value={value}
          rows={1}
          autoComplete="off"
          className="max-h-60 min-h-9 resize-none overflow-y-auto py-1.5 leading-5 md:text-[15px]"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            const action = editorKeyAction({
              key: event.key,
              shiftKey: event.shiftKey,
              isComposing: event.nativeEvent.isComposing,
            });
            if (action === "save") {
              event.preventDefault();
              onSave(messageId);
            }
            if (action === "cancel") onCancel();
          }}
        />

        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="secondary"
            className="h-8 w-8 p-0 text-primary [&_svg]:size-4"
            onClick={() => onSave(messageId)}
          >
            <Check />
            <span className="sr-only">Salvar edição</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            className="h-8 w-8 p-0 text-muted-foreground [&_svg]:size-4"
            onClick={onCancel}
          >
            <X />
            <span className="sr-only">Cancelar edição</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function MessageActions({
  isOwnMessage,
  canReply,
  canDeleteMessage,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: Readonly<{
  isOwnMessage: boolean;
  canReply: boolean;
  canDeleteMessage: boolean;
  onReact?: ((emoji: string) => void) | undefined;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}>) {
  const replyChosen = useRef(false);
  const chooseReply = () => {
    replyChosen.current = true;
  };
  const replyAfterMenuCloses = (event: Event) => {
    if (!replyChosen.current) return;
    replyChosen.current = false;
    event.preventDefault();
    onReply();
  };

  return (
    <div className="absolute -right-2 -top-2.5 select-none md:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="group/action h-11 w-11 text-muted-foreground hover:bg-transparent"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-control group-hover/action:bg-muted">
              <MoreHorizontal className="h-4 w-4" />
            </span>
            <span className="sr-only">Ações da mensagem</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={replyAfterMenuCloses}>
          {onReact && (
            <>
              <div className="grid grid-cols-4 gap-0.5 px-1 py-0.5" aria-label="Reações rápidas">
                {QUICK_REACTION_EMOJIS.map((emoji) => (
                  <DropdownMenuItem
                    key={emoji}
                    onSelect={() => onReact(emoji)}
                    className="h-8 w-8 cursor-pointer justify-center p-0 text-base"
                    aria-label={`Reagir com ${emoji}`}
                  >
                    {emoji}
                  </DropdownMenuItem>
                ))}
              </div>
              <DropdownMenuSeparator />
            </>
          )}
          {canReply && (
            <DropdownMenuItem onClick={chooseReply}>
              <Reply className="h-4 w-4" />
              Responder
            </DropdownMenuItem>
          )}
          {isOwnMessage && (
            <DropdownMenuItem onClick={onEdit}>
              <Pen className="h-4 w-4" />
              Editar mensagem
            </DropdownMenuItem>
          )}
          {canDeleteMessage && (
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={onDelete}
            >
              <Trash2 className="h-4 w-4" />
              Excluir mensagem
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function DesktopMessageActions({
  isOwnMessage,
  canReply,
  canDeleteMessage,
  pickerOpen,
  onPickerOpenChange,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: Readonly<{
  isOwnMessage: boolean;
  canReply: boolean;
  canDeleteMessage: boolean;
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
  onReact?: ((emoji: string) => void) | undefined;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}>) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute right-1 top-1 z-20 hidden select-none gap-1 rounded-nested bg-panel/95 p-0.5 opacity-0 shadow-sheen backdrop-blur-sm transition-opacity md:flex md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:group-focus-within:pointer-events-auto md:focus-within:opacity-100",
        pickerOpen && "md:pointer-events-auto md:opacity-100",
      )}
    >
      {onReact && (
        <ReactionPicker
          onSelect={onReact}
          onOpenChange={onPickerOpenChange}
          triggerClassName="h-7 w-7 rounded-control bg-transparent text-ink2 hover:bg-raised hover:text-ink1"
        />
      )}
      {canReply && (
        <Button
          variant="ghost"
          className="h-7 w-7 rounded-control p-0 text-ink2 hover:bg-raised hover:text-ink1 [&_svg]:size-4"
          onClick={onReply}
        >
          <Reply />
          <span className="sr-only">Responder mensagem</span>
        </Button>
      )}
      {isOwnMessage && (
        <Button
          variant="ghost"
          className="h-7 w-7 rounded-control p-0 text-ink2 hover:bg-raised hover:text-ink1 [&_svg]:size-4"
          onClick={onEdit}
        >
          <Pen />
          <span className="sr-only">Editar mensagem</span>
        </Button>
      )}
      {canDeleteMessage && (
        <Button
          variant="ghost"
          className="h-7 w-7 rounded-control p-0 text-ink2 hover:bg-danger-soft hover:text-danger [&_svg]:size-4"
          onClick={onDelete}
        >
          <Trash2 />
          <span className="sr-only">Excluir mensagem</span>
        </Button>
      )}
    </div>
  );
}

type MessageItemProps = Readonly<{
  message: ChatMessage;
  grouped: boolean;
  isLast: boolean;
  isOwnMessage: boolean;
  canDeleteMessage: boolean;
  isEditing: boolean;
  editContent: string;
  currentUserId?: string | null | undefined;
  highlighted?: boolean | undefined;
  onStartEdit: (message: ChatMessage) => void;
  onRequestDelete: (message: ChatMessage) => void;
  onReply?: ((message: ChatMessage) => void) | undefined;
  onToggleReaction?: ((message: ChatMessage, emoji: string) => void) | undefined;
  onJumpToMessage?: ((messageId: string) => void) | undefined;
  onEditContentChange: (content: string) => void;
  onSaveEdit: (messageId: string) => void;
  onCancelEdit: () => void;
  onRoomClick: ((roomName: string) => void) | undefined;
}>;

export const MessageItem = memo(function MessageItem({
  message,
  grouped,
  isLast,
  isOwnMessage,
  canDeleteMessage,
  isEditing,
  editContent,
  currentUserId = null,
  highlighted = false,
  onStartEdit,
  onRequestDelete,
  onReply,
  onToggleReaction,
  onJumpToMessage,
  onEditContentChange,
  onSaveEdit,
  onCancelEdit,
  onRoomClick,
}: MessageItemProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const canReply = onReply !== undefined;
  const canReact = onToggleReaction !== undefined;
  const canJump = onJumpToMessage !== undefined;
  const reactions = message.reactions ?? [];
  const hasActions = !isEditing && (canReact || canReply || canDeleteMessage);
  const replyTo = message.replyTo;

  return (
    <li
      data-message-id={message.id}
      tabIndex={-1}
      className={cn(
        "rounded-panel transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
        !grouped && "pt-4",
        !isLast && "[content-visibility:auto] [contain-intrinsic-size:auto_4rem]",
        highlighted && "bg-primary/10 ring-1 ring-primary/50",
      )}
    >
      <div className="group relative flex gap-3 rounded-panel px-1 py-0.5 transition-colors hover:z-10 hover:bg-hover/70 sm:gap-4 sm:px-2">
        <div className="w-10 shrink-0">
          {grouped ? (
            <time
              dateTime={message.createdAt}
              title={formatMessageDateTime(message.createdAt)}
              className="block pt-0.5 text-right font-mono text-[11px] leading-5 tabular-nums text-ink3 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-60"
            >
              {formatMessageTime(message.createdAt)}
            </time>
          ) : (
            <ProfileCardTrigger
              userId={message.userId}
              username={message.username}
              displayName={message.displayName}
              pointerOnly
              className="block rounded-[calc(var(--radius-panel)-0.5rem)] transition-opacity hover:opacity-80 motion-reduce:transition-none"
            >
              <ProfileAvatar
                username={message.username}
                avatarURL={message.avatarURL}
                className="h-10 w-10 rounded-[calc(var(--radius-panel)-0.5rem)] text-sm"
              />
            </ProfileCardTrigger>
          )}
        </div>

        <div className="relative min-w-0 flex-1 md:min-h-6">
          {!grouped && (
            <div className="flex min-w-0 items-baseline gap-2">
              <ProfileCardTrigger
                userId={message.userId}
                username={message.username}
                displayName={message.displayName}
                className="min-w-0 truncate rounded-sm text-[15px] font-medium text-ink1 hover:text-brand hover:underline"
              >
                {message.displayName || message.username}
              </ProfileCardTrigger>

              <time
                dateTime={message.createdAt}
                title={formatMessageDateTime(message.createdAt)}
                className="shrink-0 font-mono text-xs tabular-nums text-ink3"
              >
                {formatMessageTime(message.createdAt)}
              </time>
              <EditedLabel message={message} />
            </div>
          )}

          {hasActions && (
            <DesktopMessageActions
              isOwnMessage={isOwnMessage}
              canReply={canReply}
              canDeleteMessage={canDeleteMessage}
              pickerOpen={pickerOpen}
              onPickerOpenChange={setPickerOpen}
              onReact={canReact ? (emoji) => onToggleReaction(message, emoji) : undefined}
              onReply={() => onReply?.(message)}
              onEdit={() => onStartEdit(message)}
              onDelete={() => onRequestDelete(message)}
            />
          )}

          {replyTo && (
            <div
              className={cn(
                "relative mb-1 flex min-w-0 max-w-full items-center gap-1.5 rounded-control text-xs",
                canJump &&
                  "-mx-1 px-1 py-0.5 transition-colors hover:bg-hover/80 motion-reduce:transition-none",
              )}
            >
              {canJump && (
                <button
                  type="button"
                  aria-label={`Ir para mensagem de @${replyTo.username}`}
                  onClick={() => onJumpToMessage(replyTo.id)}
                  className="absolute inset-0 cursor-pointer rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              )}
              <CornerUpLeft
                className="pointer-events-none h-3.5 w-3.5 shrink-0 text-ink3"
                aria-hidden="true"
              />
              <span className="pointer-events-none max-w-[40%] shrink-0 truncate font-mono font-medium text-ink2">
                @{replyTo.username}
              </span>
              <span className="pointer-events-none min-w-0 flex-1 truncate text-ink3">
                <ReplyPreviewContent content={replyTo.content} />
              </span>
            </div>
          )}

          {isEditing ? (
            <MessageEditor
              messageId={message.id}
              value={editContent}
              onChange={onEditContentChange}
              onSave={onSaveEdit}
              onCancel={onCancelEdit}
            />
          ) : (
            <div
              className={`relative text-[15px] leading-normal text-foreground/90 ${hasActions ? "pr-9 md:pr-0" : ""}`}
            >
              <div className="[&>:not(pre)]:max-w-[70ch]">
                <Markdown content={message.content} onRoomClick={onRoomClick} />
              </div>
              {message.attachments && message.attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <MessageImages attachments={message.attachments} />
                </div>
              )}
              {reactions.length > 0 && (
                <fieldset
                  className="m-0 mt-1.5 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0"
                  aria-label="Reações"
                >
                  {reactions.map((reaction) => {
                    const reacted = hasReacted(reaction, currentUserId);
                    return (
                      <button
                        key={reaction.emoji}
                        type="button"
                        disabled={!canReact}
                        aria-pressed={reacted}
                        aria-label={`${reaction.emoji} ${reaction.count}${reacted ? ", você reagiu" : ""}`}
                        onClick={() => onToggleReaction?.(message, reaction.emoji)}
                        className={cn(
                          "inline-flex h-6 cursor-pointer items-center gap-1 rounded-control px-1.5 font-mono text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default motion-reduce:transition-none",
                          reacted
                            ? "bg-brand-soft text-brand shadow-sheen hover:bg-brand-soft/80"
                            : "bg-panel text-ink2 shadow-sheen hover:bg-raised hover:text-ink1",
                        )}
                      >
                        <span aria-hidden="true">{reaction.emoji}</span>
                        <span>{reaction.count}</span>
                      </button>
                    );
                  })}
                  {canReact && (
                    <ReactionPicker
                      align="start"
                      onSelect={(emoji) => onToggleReaction(message, emoji)}
                      triggerClassName="h-6 w-6 rounded-control bg-transparent text-ink3 opacity-0 transition-opacity hover:bg-raised hover:text-ink1 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-70 [&_svg]:size-3.5"
                    />
                  )}
                </fieldset>
              )}
              {grouped && <EditedLabel message={message} />}
              {hasActions && (
                <MessageActions
                  isOwnMessage={isOwnMessage}
                  canReply={canReply}
                  canDeleteMessage={canDeleteMessage}
                  onReact={canReact ? (emoji) => onToggleReaction(message, emoji) : undefined}
                  onReply={() => onReply?.(message)}
                  onEdit={() => onStartEdit(message)}
                  onDelete={() => onRequestDelete(message)}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
});
