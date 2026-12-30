import { toast } from "sonner";

import { updateMessage } from "@/lib/vozzera/api";
import { anchoredScrollTop, dateGroupLabelFor, isNearBottom, isPrepend } from "@/lib/vozzera/chat";
import { lastOwnMessage, shouldGroupMessages } from "@/lib/vozzera/message-display";
import { useAuth } from "@/lib/vozzera/useAuth";
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { OlderHistory } from "@/lib/vozzera/chat-history";
import type { ChatMessage } from "@/lib/vozzera/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FantasmaMascot } from "@/components/vozzera/FantasmaMascot";
import { MessageItem } from "@/components/vozzera/MessageItem";
import { TypingIndicator } from "@/components/vozzera/TypingIndicator";
import { Skeleton } from "@/components/ui/skeleton";

function olderStatusText(history: OlderHistory): string {
  if (history.failed) return "Não consegui carregar as mensagens antigas.";
  if (history.loading) return "Carregando mensagens antigas…";
  if (history.nextBefore === null) return "Início da conversa";
  return "";
}

const MAX_JUMP_LOAD_PAGES = 5;
const JUMP_HIGHLIGHT_MS = 1600;
const MISSING_REPLY_TOAST = "Mensagem original não encontrada ou removida";

function findMessageElement(container: HTMLElement | null, messageId: string): HTMLElement | null {
  if (!container) return null;
  for (const element of Array.from(container.querySelectorAll<HTMLElement>("[data-message-id]"))) {
    if (element.dataset["messageId"] === messageId) return element;
  }
  return null;
}

type PendingJump = {
  targetId: string;
  roomId: string;
  pagesRequested: number;
  sawLoading: boolean;
  requestedCursor: string;
};

export const MessageList = memo(function MessageList({
  messages,
  loading,
  roomId,
  roomName,
  typingText,
  canModerateMessages,
  currentUserId = null,
  onDelete,
  onUpdateMessage,
  onReply,
  onToggleReaction,
  onRoomClick,
  unreadMarkerMessageId,
  onUnreadMarkerRead,
  historyFailed = false,
  onRetryHistory,
  editLastRequest = 0,
  olderHistory,
  onLoadOlder,
  searchQuery = "",
  showEmptyMascot = true,
  emptyTitle,
  emptyDescription,
}: Readonly<{
  messages: ChatMessage[];
  loading: boolean;
  roomId: string;
  roomName: string;
  typingText: string | null;
  canModerateMessages: boolean;
  currentUserId?: string | null | undefined;
  onDelete: (message: ChatMessage) => void;
  onUpdateMessage?:
    ((roomId: string, messageId: string, content: string) => Promise<unknown>) | undefined;
  onReply?: (message: ChatMessage) => void;
  onToggleReaction?: ((roomId: string, messageId: string, emoji: string) => void) | undefined;
  onRoomClick: ((roomName: string) => void) | undefined;
  unreadMarkerMessageId?: string | null;
  onUnreadMarkerRead?: (roomId: string) => void;
  historyFailed?: boolean;
  onRetryHistory?: (roomId: string) => void;
  editLastRequest?: number;
  olderHistory?: OlderHistory | undefined;
  onLoadOlder?: ((roomId: string) => Promise<void> | void) | undefined;
  searchQuery?: string;
  showEmptyMascot?: boolean;
  emptyTitle?: string | undefined;
  emptyDescription?: string | undefined;
}>) {
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);

  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(null);
  const [olderEnabled, setOlderEnabled] = useState(false);
  const [olderSentinel, setOlderSentinel] = useState<HTMLLIElement | null>(null);
  const listSnapshotRef = useRef<{
    firstId: string | undefined;
    lastId: string | undefined;
    height: number;
  } | null>(null);
  const unreadMarkerRef = useRef<HTMLLIElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const stuckToBottomRef = useRef(true);
  const editContentRef = useRef(editContent);
  const savingEditRef = useRef(false);
  const messagesRef = useRef(messages);
  const olderHistoryRef = useRef(olderHistory);
  const pendingJumpRef = useRef<PendingJump | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handledEditRequestRef = useRef(editLastRequest);
  const editingIdRef = useRef(editingMessageId);
  const focusAfterEditRef = useRef<string | null>(null);
  const username = useAuth().username;

  scrollContainerRef.current = scrollContainer;
  editContentRef.current = editContent;
  editingIdRef.current = editingMessageId;
  messagesRef.current = messages;
  olderHistoryRef.current = olderHistory;

  const scrollToBottom = useCallback(() => {
    if (!scrollContainer) return;

    scrollContainer.scrollTop = scrollContainer.scrollHeight;
    stuckToBottomRef.current = true;
    setShowJumpToLatest(false);
  }, [scrollContainer]);

  const highlightAndScroll = useCallback((targetId: string): boolean => {
    const element = findMessageElement(scrollContainerRef.current, targetId);
    if (!element) return false;

    stuckToBottomRef.current = false;
    element.scrollIntoView?.({ behavior: "smooth", block: "center" });
    element.focus({ preventScroll: true });
    setHighlightedMessageId(targetId);

    if (highlightTimerRef.current !== null) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      highlightTimerRef.current = null;
      setHighlightedMessageId(null);
    }, JUMP_HIGHLIGHT_MS);
    return true;
  }, []);

  const handleJumpToMessage = useCallback(
    (targetId: string) => {
      if (highlightAndScroll(targetId)) return;

      const history = olderHistoryRef.current;
      if (!onLoadOlder || !history || history.nextBefore === null || history.failed) {
        toast(MISSING_REPLY_TOAST, { id: "reply-target-missing" });
        return;
      }

      pendingJumpRef.current = {
        targetId,
        roomId,
        pagesRequested: 1,
        sawLoading: false,
        requestedCursor: history.nextBefore,
      };
      void onLoadOlder(roomId);
    },
    [highlightAndScroll, onLoadOlder, roomId],
  );

  useEffect(() => {
    return () => {
      pendingJumpRef.current = null;
      setHighlightedMessageId(null);
      if (highlightTimerRef.current !== null) {
        clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
    };
  }, [roomId]);

  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending) return;

    if (pending.roomId !== roomId) {
      pendingJumpRef.current = null;
      return;
    }

    if (messages.some((message) => message.id === pending.targetId)) {
      pendingJumpRef.current = null;
      highlightAndScroll(pending.targetId);
      return;
    }

    if (!olderHistory) return;
    if (olderHistory.loading) {
      pending.sawLoading = true;
      return;
    }

    const settled =
      olderHistory.failed ||
      olderHistory.nextBefore !== pending.requestedCursor ||
      pending.sawLoading;
    if (!settled) return;

    if (
      olderHistory.failed ||
      olderHistory.nextBefore === null ||
      olderHistory.nextBefore === pending.requestedCursor ||
      pending.pagesRequested >= MAX_JUMP_LOAD_PAGES
    ) {
      pendingJumpRef.current = null;
      toast(MISSING_REPLY_TOAST, { id: "reply-target-missing" });
      return;
    }

    pending.pagesRequested += 1;
    pending.sawLoading = false;
    pending.requestedCursor = olderHistory.nextBefore;
    void onLoadOlder?.(roomId);
  }, [messages, olderHistory, roomId, highlightAndScroll, onLoadOlder]);

  const handleScroll = useCallback(() => {
    if (!scrollContainer) return;

    const marker = unreadMarkerRef.current;
    if (
      marker &&
      marker.getBoundingClientRect().bottom <= scrollContainer.getBoundingClientRect().top
    ) {
      onUnreadMarkerRead?.(roomId);
    }

    stuckToBottomRef.current = isNearBottom(scrollContainer);
    if (stuckToBottomRef.current) setShowJumpToLatest(false);
  }, [onUnreadMarkerRead, roomId, scrollContainer]);

  useEffect(() => {
    if (!scrollContainer) return;

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true });

    return () => scrollContainer.removeEventListener("scroll", handleScroll);
  }, [handleScroll, scrollContainer]);

  useEffect(() => {
    if (!scrollContainer || typeof ResizeObserver === "undefined") return;

    const keepPinnedToBottom = () => {
      if (stuckToBottomRef.current) scrollContainer.scrollTop = scrollContainer.scrollHeight;
    };
    const observer = new ResizeObserver(keepPinnedToBottom);
    observer.observe(scrollContainer);
    for (const child of Array.from(scrollContainer.children)) observer.observe(child);

    return () => observer.disconnect();
  }, [scrollContainer]);

  useEffect(() => {
    setOlderEnabled(false);
    if (loading) return;
    scrollToBottom();
    setOlderEnabled(true);
  }, [loading, roomId, scrollToBottom]);

  const firstMessageId = messages[0]?.id;
  const lastMessageId = messages[messages.length - 1]?.id;

  useLayoutEffect(() => {
    const snapshot = listSnapshotRef.current;
    const ends = { firstId: firstMessageId, lastId: lastMessageId };
    if (scrollContainer && snapshot && isPrepend(snapshot, ends)) {
      scrollContainer.scrollTop = anchoredScrollTop({
        scrollTop: scrollContainer.scrollTop,
        previousHeight: snapshot.height,
        height: scrollContainer.scrollHeight,
      });
    }
    listSnapshotRef.current = scrollContainer
      ? { ...ends, height: scrollContainer.scrollHeight }
      : null;
  }, [firstMessageId, lastMessageId, scrollContainer]);

  const hasMoreOlder = olderHistory !== undefined && olderHistory.nextBefore !== null;
  const olderIdle = hasMoreOlder && !olderHistory.loading && !olderHistory.failed;

  useEffect(() => {
    if (!scrollContainer || !olderSentinel || !olderEnabled || !olderIdle || !onLoadOlder) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void onLoadOlder(roomId);
      },
      { root: scrollContainer, rootMargin: "200px 0px 0px 0px" },
    );
    observer.observe(olderSentinel);

    return () => observer.disconnect();
  }, [olderEnabled, olderIdle, olderSentinel, onLoadOlder, roomId, scrollContainer]);

  const latestMessage = messages[messages.length - 1];
  const latestMessageId = latestMessage?.id;
  const latestMessageIsMine = latestMessage?.username === username;

  useEffect(() => {
    if (loading || !latestMessageId) return;

    if (latestMessageIsMine || stuckToBottomRef.current) {
      scrollToBottom();
      return;
    }

    setShowJumpToLatest(true);
  }, [latestMessageId, latestMessageIsMine, loading, scrollToBottom]);

  useEffect(() => {
    if (loading || !unreadMarkerMessageId || !onUnreadMarkerRead) return;
    const marker = unreadMarkerRef.current;
    if (!scrollContainer || !marker) return;

    marker.scrollIntoView({ block: "center" });
    stuckToBottomRef.current = isNearBottom(scrollContainer);
  }, [loading, onUnreadMarkerRead, scrollContainer, unreadMarkerMessageId]);

  useEffect(() => {
    const messageId = focusAfterEditRef.current;
    if (editingMessageId !== null || !messageId || !scrollContainer) return;

    focusAfterEditRef.current = null;
    scrollContainer.querySelector<HTMLElement>(`[data-message-id="${messageId}"]`)?.focus();
  }, [editingMessageId, scrollContainer]);

  const closeEditing = useCallback((messageId: string) => {
    if (editingIdRef.current !== messageId) return;
    focusAfterEditRef.current = messageId;
    setEditingMessageId(null);
    setEditContent("");
  }, []);

  const startEditing = useCallback((message: ChatMessage) => {
    setEditingMessageId(message.id);
    setEditContent(message.content);
  }, []);

  useEffect(() => {
    if (editLastRequest === handledEditRequestRef.current) return;
    handledEditRequestRef.current = editLastRequest;

    const target = lastOwnMessage(messagesRef.current, username);
    if (target) startEditing(target);
  }, [editLastRequest, startEditing, username]);

  const cancelEditing = useCallback(() => {
    const messageId = editingIdRef.current;
    if (messageId) closeEditing(messageId);
  }, [closeEditing]);

  const handleEditContentChange = useCallback((content: string) => {
    setEditContent(content);
  }, []);

  const editMessage = useCallback(
    async (messageId: string) => {
      const content = editContentRef.current.trim();

      if (!content || savingEditRef.current) return;

      const original = messagesRef.current.find((message) => message.id === messageId);
      if (original?.content === content) {
        closeEditing(messageId);
        return;
      }

      savingEditRef.current = true;

      try {
        await (onUpdateMessage ?? updateMessage)(roomId, messageId, content);

        closeEditing(messageId);
      } catch (error) {
        console.error(`Falha ao editar a mensagem ${messageId}:`, error);
        toast.error("Não consegui salvar a edição. Tente de novo.", {
          id: "message-edit-failed",
        });
      } finally {
        savingEditRef.current = false;
      }
    },
    [closeEditing, onUpdateMessage, roomId],
  );

  const handleSaveEdit = useCallback(
    (messageId: string) => {
      void editMessage(messageId);
    },
    [editMessage],
  );

  const handleToggleReaction = useCallback(
    (message: ChatMessage, emoji: string) => {
      onToggleReaction?.(roomId, message.id, emoji);
    },
    [onToggleReaction, roomId],
  );

  const searchTerm = searchQuery.trim();

  if (loading) {
    return (
      <div className="min-w-0 flex-1 overflow-hidden px-2 py-4 sm:px-4">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="mb-4 flex gap-3 px-1 sm:gap-4 sm:px-2">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2 pt-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (messages.length === 0 && historyFailed) {
    return (
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 items-center justify-center px-6 text-center">
          <div>
            <p className="text-base font-medium text-foreground">
              Não consegui carregar o histórico de #{roomName}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() => onRetryHistory?.(roomId)}
            >
              Tentar de novo
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (messages.length === 0 && searchTerm.length > 0) {
    return (
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 items-center justify-center px-6 text-center">
          <div>
            <FantasmaMascot variant="procurando" size={56} className="mx-auto mb-3" />
            <p className="text-base font-medium text-ink1">Nenhuma mensagem encontrada</p>
            <p className="mt-1 text-[15px] text-ink2">
              Nada no histórico carregado combina com “{searchTerm}”.
            </p>
          </div>
        </div>
        <TypingIndicator text={typingText} />
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-1 items-center justify-center px-6 text-center">
          <div>
            {showEmptyMascot && <FantasmaMascot variant="oi" size={48} className="mx-auto mb-3" />}
            <p className="text-base font-medium text-ink1">
              {emptyTitle ?? `Silêncio absoluto em #${roomName}`}
            </p>
            {(emptyDescription ?? "Manda a primeira mensagem.") && (
              <p className="mt-1 text-[15px] text-ink2">
                {emptyDescription ?? "Manda a primeira mensagem."}
              </p>
            )}
          </div>
        </div>
        <TypingIndicator text={typingText} />
      </div>
    );
  }

  return (
    <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
      {historyFailed && (
        <div className="flex items-center justify-center gap-2 bg-panel/80 px-3 py-1.5 text-xs text-ink2">
          <span>Não consegui atualizar o histórico.</span>
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-xs"
            onClick={() => onRetryHistory?.(roomId)}
          >
            Tentar de novo
          </Button>
        </div>
      )}
      <div
        ref={setScrollContainer}
        className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-2 py-4 [overflow-anchor:none] sm:px-4"
      >
        <ol className="space-y-0.5">
          {olderHistory && (
            <li
              ref={setOlderSentinel}
              className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground"
            >
              <span role="status">{olderStatusText(olderHistory)}</span>
              {olderHistory.failed && (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-xs"
                  onClick={() => onLoadOlder?.(roomId)}
                >
                  Tentar de novo
                </Button>
              )}
            </li>
          )}
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const dateLabel = dateGroupLabelFor(message.createdAt);
            const previousDateLabel = previous ? dateGroupLabelFor(previous.createdAt) : null;
            const startsDateGroup = dateLabel !== previousDateLabel;
            const startsUnreadGroup = message.id === unreadMarkerMessageId;
            const grouped =
              !startsDateGroup && !startsUnreadGroup && shouldGroupMessages(previous, message);
            const isEditing = editingMessageId === message.id;
            const isOwnMessage = username === message.username;
            const canDeleteMessage = isOwnMessage || canModerateMessages;

            return (
              <Fragment key={message.id}>
                {startsDateGroup && dateLabel && (
                  <li
                    role="separator"
                    aria-label={dateLabel}
                    className="flex items-center gap-3 py-4 font-mono text-xs text-ink3"
                  >
                    <span className="h-px flex-1 bg-raised" />
                    <span>{dateLabel}</span>
                    <span className="h-px flex-1 bg-raised" />
                  </li>
                )}
                {startsUnreadGroup && (
                  <li
                    ref={unreadMarkerRef}
                    role="separator"
                    aria-label="Mensagens não lidas"
                    className="flex items-center gap-3 py-4 text-xs font-medium text-brand"
                  >
                    <span className="h-px flex-1 bg-brand/60" />
                    <span>Não lidas desde a sua última visita</span>
                    <span className="h-px flex-1 bg-brand/60" />
                  </li>
                )}
                <MessageItem
                  message={message}
                  grouped={grouped}
                  isLast={index === messages.length - 1}
                  isOwnMessage={isOwnMessage}
                  canDeleteMessage={canDeleteMessage}
                  isEditing={isEditing}
                  editContent={isEditing ? editContent : ""}
                  currentUserId={currentUserId}
                  highlighted={highlightedMessageId === message.id}
                  onStartEdit={startEditing}
                  onRequestDelete={setDeleteTarget}
                  onReply={onReply}
                  onToggleReaction={onToggleReaction ? handleToggleReaction : undefined}
                  onJumpToMessage={handleJumpToMessage}
                  onEditContentChange={handleEditContentChange}
                  onSaveEdit={handleSaveEdit}
                  onCancelEdit={cancelEditing}
                  onRoomClick={onRoomClick}
                />
              </Fragment>
            );
          })}
        </ol>
      </div>

      {showJumpToLatest && (
        <button
          type="button"
          onClick={scrollToBottom}
          className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink shadow-float"
        >
          Ir para a última mensagem
        </button>
      )}

      <TypingIndicator text={typingText} />

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-[18px] bg-panel shadow-float">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir mensagem?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação não pode ser desfeita. A mensagem some para todos na sala.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteTarget && onDelete(deleteTarget)}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});
