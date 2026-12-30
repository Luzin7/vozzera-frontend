import { MessageSquare, X } from "lucide-react";
import { memo } from "react";

import { Button } from "@/components/ui/button";
import { MessageComposer } from "@/components/vozzera/MessageComposer";
import { MessageList } from "@/components/vozzera/MessageList";
import type { OlderHistory } from "@/lib/vozzera/chat-history";
import type { DraftStore } from "@/lib/vozzera/message-display";
import type { ChatMessage } from "@/lib/vozzera/types";
import { useReplyTarget } from "@/lib/vozzera/use-reply-target";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  roomId: string;
  roomName: string;
  drafts: DraftStore;
  messages: ChatMessage[];
  loading: boolean;
  typingText: string | null;
  canModerateMessages: boolean;
  currentUserId?: string | null | undefined;
  disabled: boolean;
  onDelete: (message: ChatMessage) => void;
  onToggleReaction?: ((roomId: string, messageId: string, emoji: string) => void) | undefined;
  onSend: (content: string, attachmentIds?: string[], replyToId?: string) => void;
  onTypingChange: (typing: boolean) => void;
  onClose: () => void;
  historyFailed: boolean;
  onRetryHistory: (roomId: string) => void;
  olderHistory?: OlderHistory | undefined;
  onLoadOlder?: ((roomId: string) => void) | undefined;
  editLastRequest: number;
  onEditLast: () => void;
};

export const VoiceChatDock = memo(function VoiceChatDock({
  className,
  roomId,
  roomName,
  drafts,
  messages,
  loading,
  typingText,
  canModerateMessages,
  currentUserId = null,
  disabled,
  onDelete,
  onToggleReaction,
  onSend,
  onTypingChange,
  onClose,
  historyFailed,
  onRetryHistory,
  olderHistory,
  onLoadOlder,
  editLastRequest,
  onEditLast,
}: Readonly<Props>) {
  const { replyingTo, startReply, cancelReply } = useReplyTarget(roomId, messages);

  const send = (content: string, attachmentIds?: string[]) => {
    onSend(content, attachmentIds, replyingTo?.id);
    cancelReply();
  };

  return (
    <aside
      className={cn(
        "flex min-w-0 shrink-0 flex-col border-l border-border bg-background md:w-80 lg:w-96",
        className,
      )}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3">
        <MessageSquare className="h-5 w-5 shrink-0 text-muted-foreground" />
        <h2 className="min-w-0 truncate text-base font-semibold text-foreground">
          Chat da chamada
        </h2>
        <Button
          size="icon"
          variant="ghost"
          className="ml-auto h-11 w-11 shrink-0 [&_svg]:size-5"
          onClick={onClose}
        >
          <X />
          <span className="sr-only">Fechar chat da chamada</span>
        </Button>
      </header>

      <MessageList
        messages={messages}
        loading={loading}
        roomId={roomId}
        roomName={roomName}
        typingText={typingText}
        canModerateMessages={canModerateMessages}
        currentUserId={currentUserId}
        onDelete={onDelete}
        onReply={startReply}
        onToggleReaction={onToggleReaction}
        onRoomClick={undefined}
        historyFailed={historyFailed}
        onRetryHistory={onRetryHistory}
        olderHistory={olderHistory}
        onLoadOlder={onLoadOlder}
        editLastRequest={editLastRequest}
      />
      <MessageComposer
        key={roomId}
        roomId={roomId}
        drafts={drafts}
        roomName={roomName}
        disabled={disabled}
        messages={messages}
        replyingTo={replyingTo}
        onSend={send}
        onCancelReply={cancelReply}
        onTypingChange={onTypingChange}
        onEditLast={onEditLast}
      />
    </aside>
  );
});
