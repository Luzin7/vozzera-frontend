import { ImagePlus, Reply, SendHorizonal, X } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { shouldShowCharCounter, shouldShowSendHint } from "@/lib/vozzera/composer-hints";
import { composerPlaceholder } from "@/lib/vozzera/composer-placeholder";
import type { DraftStore } from "@/lib/vozzera/message-display";
import { ReplyPreviewContent } from "@/components/vozzera/ReplyPreviewContent";
import { shouldCancelReplyOnKey } from "@/lib/vozzera/reply-target";
import { useImageUploads } from "@/lib/vozzera/use-image-uploads";
import { MAX_MESSAGE_LENGTH } from "@/lib/vozzera/types";
import type { ChatMessage } from "@/lib/vozzera/types";

export const MessageComposer = memo(function MessageComposer({
  roomId,
  roomName,
  drafts,
  disabled,
  replyingTo,
  messages = [],
  onSend,
  onCancelReply,
  onTypingChange,
  onEditLast,
}: Readonly<{
  roomId: string;
  roomName: string;
  drafts: DraftStore;
  disabled: boolean;
  replyingTo?: ChatMessage | null;
  messages?: ChatMessage[];
  onSend: (content: string, attachmentIds?: string[]) => void;
  onCancelReply?: () => void;
  onTypingChange: (typing: boolean) => void;
  onEditLast?: () => void;
}>) {
  const [value, setValue] = useState(() => drafts.get(roomId));
  const [focused, setFocused] = useState(false);
  const [pendingIds, setPendingIds] = useState<string[] | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { uploads, addImages, removeImage, clearImages } = useImageUploads();
  const trimmed = value.trim();
  const canSend =
    !disabled &&
    !pendingIds &&
    (trimmed.length > 0 || uploads.some((item) => item.attachment)) &&
    trimmed.length <= MAX_MESSAGE_LENGTH &&
    uploads.every((item) => item.attachment);
  const canCancelReply = onCancelReply !== undefined;
  const replyTargetId = replyingTo?.id ?? null;

  useEffect(() => {
    onTypingChange(false);
    inputRef.current?.focus();
  }, [roomId, onTypingChange]);

  useEffect(() => {
    if (!replyTargetId) return;
    inputRef.current?.focus();
  }, [replyTargetId]);

  useEffect(() => {
    if (!pendingIds) return;
    const confirmed = messages.some((message) =>
      pendingIds.every((id) => message.attachments?.some((attachment) => attachment.id === id)),
    );
    if (!confirmed) return;
    setPendingIds(null);
    clearImages();
    setValue("");
    setSendError(null);
    drafts.clear(roomId);
  }, [messages, pendingIds, drafts, roomId, clearImages]);

  useEffect(() => {
    if (!pendingIds) return;
    const timer = window.setTimeout(() => {
      setPendingIds(null);
      setSendError(
        "Não foi possível confirmar o envio. Confira a conversa antes de tentar novamente.",
      );
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [pendingIds]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const submit = () => {
    if (!canSend) return;
    const ids = uploads.flatMap((item) => (item.attachment ? [item.attachment.id] : []));
    if (ids.length > 0) {
      setPendingIds(ids);
      setSendError(null);
      onSend(trimmed, ids);
      onTypingChange(false);
      return;
    }
    onSend(trimmed);
    onTypingChange(false);
    drafts.clear(roomId);
    setValue("");
  };

  return (
    <div className="w-full bg-stage px-2 pb-1.5 sm:px-4 sm:pb-2">
      {replyingTo && (
        <div className="mb-1.5 flex min-w-0 items-center gap-2 rounded-nested bg-panel px-3 py-1.5 shadow-sheen">
          <Reply className="h-3.5 w-3.5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1 text-xs">
            <p className="truncate font-medium text-ink1">Respondendo a @{replyingTo.username}</p>
            <p className="truncate text-ink2">
              <ReplyPreviewContent content={replyingTo.content} />
            </p>
          </div>
          {canCancelReply && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 text-ink2 hover:text-ink1 md:h-8 md:w-8"
              onClick={onCancelReply}
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Cancelar resposta</span>
            </Button>
          )}
        </div>
      )}
      {pendingIds && <output className="mb-2 block text-xs text-ink2">Enviando mensagem…</output>}
      {sendError && <output className="mb-2 block text-xs text-danger">{sendError}</output>}
      {uploads.length > 0 && (
        <div className="mb-2 flex gap-2 overflow-x-auto" aria-label="Imagens anexadas">
          {uploads.map((item) => (
            <div
              key={item.key}
              className="flex min-w-36 items-center gap-2 rounded-panel bg-panel p-2 text-xs shadow-sheen"
            >
              {item.attachment && (
                <img
                  src={item.attachment.url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 shrink-0 rounded-[calc(var(--radius-panel)-0.5rem)] object-cover"
                />
              )}
              <span
                className={
                  item.error ? "max-w-48 flex-1 text-destructive" : "min-w-0 flex-1 truncate"
                }
              >
                {item.error ?? (item.attachment ? item.name : `${item.name} · ${item.progress}%`)}
              </span>
              <button
                type="button"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[calc(var(--radius-panel)-0.5rem)] hover:bg-muted"
                disabled={pendingIds !== null}
                onClick={() => removeImage(item.key)}
                aria-label={`Remover ${item.name}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex min-h-11 min-w-0 items-end gap-1 rounded-panel bg-panel p-1.5 shadow-card transition-colors focus-within:bg-raised motion-reduce:transition-none">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            setSendError(
              files.length > 10 - uploads.length
                ? "Você pode anexar até 10 imagens por mensagem."
                : null,
            );
            void addImages(files);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 text-muted-foreground hover:text-foreground md:h-10 md:w-10 [&_svg]:size-5"
          disabled={
            disabled ||
            pendingIds !== null ||
            uploads.length >= 10 ||
            uploads.some((item) => !item.attachment && !item.error)
          }
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus />
          <span className="sr-only">Anexar imagens</span>
        </Button>
        <Textarea
          ref={inputRef}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            drafts.set(roomId, e.target.value);
            onTypingChange(e.target.value.length > 0);
          }}
          onPaste={(event) => {
            const transfer = event.clipboardData;
            const files = Array.from(transfer.files).filter((file) =>
              file.type.startsWith("image/"),
            );
            if (files.length === 0) {
              for (const item of Array.from(transfer.items ?? [])) {
                if (item.kind !== "file" || !item.type.startsWith("image/")) continue;
                const file = item.getAsFile();
                if (file) files.push(file);
              }
            }
            if (files.length === 0) return;
            if (!transfer.getData("text/plain")) event.preventDefault();
            if (uploads.length >= 10 || uploads.some((item) => !item.attachment && !item.error)) {
              setSendError("Aguarde os envios ou remova uma imagem antes de adicionar outra.");
              return;
            }
            setSendError(
              files.length > 10 - uploads.length
                ? "Você pode anexar até 10 imagens por mensagem."
                : null,
            );
            void addImages(files);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
              return;
            }

            if (e.key === "ArrowUp" && value === "" && onEditLast) {
              e.preventDefault();
              onEditLast();
              return;
            }

            if (!onCancelReply) return;
            const cancelsReply = shouldCancelReplyOnKey({
              key: e.key,
              isComposing: e.nativeEvent.isComposing,
              replying: Boolean(replyingTo),
            });
            if (!cancelsReply) return;
            e.preventDefault();
            onCancelReply();
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          rows={1}
          maxLength={MAX_MESSAGE_LENGTH}
          disabled={disabled || pendingIds !== null}
          placeholder={composerPlaceholder({ roomName, disabled })}
          className="max-h-40 min-h-11 min-w-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-3 leading-5 shadow-none placeholder:overflow-hidden placeholder:text-ellipsis placeholder:whitespace-nowrap focus-visible:ring-0 md:min-h-10 md:py-2.5 md:text-[15px]"
        />
        <Button
          size="icon"
          className="h-11 w-11 shrink-0 md:h-10 md:w-10 [&_svg]:size-5"
          disabled={!canSend}
          onClick={submit}
        >
          <SendHorizonal />
          <span className="sr-only">Enviar</span>
        </Button>
      </div>
      <p className="mt-1 flex min-h-4 justify-between gap-2 px-1 text-xs text-muted-foreground">
        <span>
          {shouldShowSendHint({ focused, empty: trimmed.length === 0 }) &&
            "Enter envia, Shift+Enter quebra linha"}
        </span>
        {shouldShowCharCounter(trimmed.length, MAX_MESSAGE_LENGTH) && (
          <span className="font-mono tabular-nums text-ink3">
            {trimmed.length}/{MAX_MESSAGE_LENGTH}
          </span>
        )}
      </p>
    </div>
  );
});
