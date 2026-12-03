import { memo, useEffect, useLayoutEffect, useRef } from "react";

import { ProfileAvatar } from "@/components/vozzera/ProfileAvatar";
import { ProfileCardTrigger } from "@/components/vozzera/ProfileCardTrigger";
import {
  editorKeyAction,
  formatEditedAt,
  formatMessageDateTime,
  formatMessageTime,
  wasEdited,
} from "@/lib/vozzera/message-display";
import type { ChatMessage } from "@/lib/vozzera/types";
import { Check, CornerUpLeft, MoreHorizontal, Pen, Reply, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { MessageImages } from "@/components/vozzera/MessageImages";
import { Markdown } from "@/components/vozzera/Markdown";
import { replyPreviewText } from "@/lib/vozzera/reply-preview";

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
  onReply,
  onEdit,
  onDelete,
}: Readonly<{
  isOwnMessage: boolean;
  canReply: boolean;
  canDeleteMessage: boolean;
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
            <span className="flex h-7 w-7 items-center justify-center rounded-md group-hover/action:bg-muted">
              <MoreHorizontal className="h-4 w-4" />
            </span>
            <span className="sr-only">Ações da mensagem</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" onCloseAutoFocus={replyAfterMenuCloses}>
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
  onReply,
  onEdit,
  onDelete,
}: Readonly<{
  isOwnMessage: boolean;
  canReply: boolean;
  canDeleteMessage: boolean;
  onReply: () => void;
  onEdit: () => void;
  onDelete: () => void;
}>) {
  return (
    <div className="pointer-events-none absolute right-0 top-0 z-20 hidden select-none gap-1 opacity-0 transition-opacity md:flex md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:group-focus-within:pointer-events-auto md:focus-within:opacity-100">
      {canReply && (
        <Button
          variant="secondary"
          className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground [&_svg]:size-4"
          onClick={onReply}
        >
          <Reply />
          <span className="sr-only">Responder mensagem</span>
        </Button>
      )}
      {isOwnMessage && (
        <Button
          variant="secondary"
          className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground [&_svg]:size-4"
          onClick={onEdit}
        >
          <Pen />
          <span className="sr-only">Editar mensagem</span>
        </Button>
      )}
      {canDeleteMessage && (
        <Button
          variant="secondary"
          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive [&_svg]:size-4"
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
  onStartEdit: (message: ChatMessage) => void;
  onRequestDelete: (message: ChatMessage) => void;
  onReply?: ((message: ChatMessage) => void) | undefined;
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
  onStartEdit,
  onRequestDelete,
  onReply,
  onEditContentChange,
  onSaveEdit,
  onCancelEdit,
  onRoomClick,
}: MessageItemProps) {
  const canReply = onReply !== undefined;
  const hasActions = !isEditing && (canReply || canDeleteMessage);

  return (
    <li
      data-message-id={message.id}
      tabIndex={-1}
      className={`rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${grouped ? "" : "pt-4"} ${!isLast ? "[content-visibility:auto] [contain-intrinsic-size:auto_4rem]" : ""}`}
    >
      <div className="group relative flex gap-3 rounded-md px-1 py-0.5 hover:z-10 hover:bg-muted/40 sm:gap-4 sm:px-2">
        <div className="w-10 shrink-0">
          {grouped ? (
            <time
              dateTime={message.createdAt}
              title={formatMessageDateTime(message.createdAt)}
              className="block pt-0.5 text-right text-[11px] leading-5 text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-60"
            >
              {formatMessageTime(message.createdAt)}
            </time>
          ) : (
            <ProfileCardTrigger
              userId={message.userId}
              username={message.username}
              displayName={message.displayName}
              pointerOnly
              className="block rounded-xl transition-opacity hover:opacity-80 motion-reduce:transition-none"
            >
              <ProfileAvatar
                username={message.username}
                avatarURL={message.avatarURL}
                className="h-10 w-10 rounded-xl text-sm"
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
                className="min-w-0 truncate rounded-sm text-[15px] font-semibold text-foreground hover:text-primary hover:underline"
              >
                {message.displayName || message.username}
              </ProfileCardTrigger>

              <time
                dateTime={message.createdAt}
                title={formatMessageDateTime(message.createdAt)}
                className="shrink-0 text-xs text-muted-foreground"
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
              onReply={() => onReply?.(message)}
              onEdit={() => onStartEdit(message)}
              onDelete={() => onRequestDelete(message)}
            />
          )}

          {message.replyTo && (
            <div className="mb-1 flex min-w-0 max-w-full items-center gap-1.5 text-xs">
              <CornerUpLeft
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="max-w-[40%] shrink-0 truncate font-semibold text-foreground/80">
                @{message.replyTo.username}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {replyPreviewText(message.replyTo.content)}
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
              {grouped && <EditedLabel message={message} />}
              {hasActions && (
                <MessageActions
                  isOwnMessage={isOwnMessage}
                  canReply={canReply}
                  canDeleteMessage={canDeleteMessage}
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
