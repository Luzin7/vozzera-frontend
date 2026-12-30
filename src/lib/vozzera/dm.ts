import type { ChatMessage, DMConversation, DMPeer, OutboundEvent } from "@/lib/vozzera/types";

export const DM_KEY_PREFIX = "dm:";

export type DMMessageCreatedEvent = Extract<OutboundEvent, { type: "dm.message.created" }>;

export function dmKeyFor(dmId: string): string {
  return `${DM_KEY_PREFIX}${dmId}`;
}

export function dmTimestampOf(conversation: DMConversation): number {
  return Date.parse(conversation.last_message_at ?? conversation.created_at) || 0;
}

export function sortDMs(conversations: readonly DMConversation[]): DMConversation[] {
  return [...conversations].sort((a, b) => dmTimestampOf(b) - dmTimestampOf(a));
}

export function upsertDM(
  conversations: readonly DMConversation[],
  next: DMConversation,
): DMConversation[] {
  const exists = conversations.some((item) => item.id === next.id);
  const updated = exists
    ? conversations.map((item) => (item.id === next.id ? next : item))
    : [next, ...conversations];
  return sortDMs(updated);
}

export function dmMessageFromEvent(event: DMMessageCreatedEvent): ChatMessage {
  return {
    id: event.id,
    roomId: dmKeyFor(event.conversation_id),
    userId: event.user_id,
    username: event.username,
    displayName: event.display_name ?? "",
    avatarURL: event.avatar_url ?? "",
    content: event.content,
    createdAt: event.created_at,
    updatedAt: "",
    replyTo: event.reply_to ?? null,
    attachments: event.attachments ?? [],
  };
}

export function applyDMMessageToConversations(
  conversations: readonly DMConversation[],
  event: DMMessageCreatedEvent,
  currentUserId: string | null,
): DMConversation[] {
  const lastMessage = {
    id: event.id,
    user_id: event.user_id,
    content: event.content,
    created_at: event.created_at,
  };
  const existing = conversations.find((item) => item.id === event.conversation_id);
  if (existing) {
    return upsertDM(conversations, {
      ...existing,
      last_message: lastMessage,
      last_message_at: event.created_at,
    });
  }

  if (currentUserId !== null && event.user_id === currentUserId) {
    return [...conversations];
  }

  const peer: DMPeer = {
    user_id: event.user_id,
    username: event.username,
    display_name: event.display_name ?? "",
    avatar_url: event.avatar_url ?? "",
  };
  return upsertDM(conversations, {
    id: event.conversation_id,
    peer,
    last_message: lastMessage,
    last_message_at: event.created_at,
    created_at: event.created_at,
  });
}

export function updateDMPeerProfile(
  conversations: readonly DMConversation[],
  update: { userId: string; username: string; displayName: string; avatarURL: string },
): DMConversation[] {
  let changed = false;
  const next = conversations.map((conversation) => {
    if (conversation.peer.user_id !== update.userId) return conversation;
    changed = true;
    return {
      ...conversation,
      peer: {
        ...conversation.peer,
        username: update.username,
        display_name: update.displayName,
        avatar_url: update.avatarURL,
      },
    };
  });
  return changed ? next : [...conversations];
}

export function dmPeerDisplayName(peer: DMPeer): string {
  return peer.display_name || peer.username;
}
