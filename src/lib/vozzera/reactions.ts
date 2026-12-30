import type { ChatMessage, MessageReaction } from "@/lib/vozzera/types";

export const QUICK_REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "👀", "🔥", "✅", "🙏"] as const;

export function hasReacted(reaction: MessageReaction, userId: string | null): boolean {
  if (!userId) return false;
  return reaction.user_ids.includes(userId);
}

export function shouldAddReaction(
  reactions: MessageReaction[] | undefined,
  emoji: string,
  userId: string,
): boolean {
  const existing = reactions?.find((reaction) => reaction.emoji === emoji);
  if (!existing) return true;
  return !existing.user_ids.includes(userId);
}

export function applyReactionAdded(
  reactions: MessageReaction[],
  payload: { emoji: string; userId: string; count?: number },
): MessageReaction[] {
  const index = reactions.findIndex((reaction) => reaction.emoji === payload.emoji);
  if (index === -1) {
    return [
      ...reactions,
      {
        emoji: payload.emoji,
        count: Math.max(payload.count ?? 1, 1),
        user_ids: [payload.userId],
      },
    ];
  }

  const current = reactions[index];
  if (!current) return reactions;
  const userIds = current.user_ids.includes(payload.userId)
    ? current.user_ids
    : [...current.user_ids, payload.userId];
  const count =
    payload.count !== undefined ? Math.max(payload.count, userIds.length) : userIds.length;
  const next = [...reactions];
  next[index] = { ...current, count, user_ids: userIds };
  return next;
}

export function applyReactionRemoved(
  reactions: MessageReaction[],
  payload: { emoji: string; userId: string; count?: number },
): MessageReaction[] {
  const index = reactions.findIndex((reaction) => reaction.emoji === payload.emoji);
  if (index === -1) return reactions;

  const current = reactions[index];
  if (!current) return reactions;
  const userIds = current.user_ids.filter((id) => id !== payload.userId);
  const count = payload.count !== undefined ? Math.max(0, payload.count) : userIds.length;
  if (count === 0) return reactions.filter((reaction) => reaction.emoji !== payload.emoji);

  const next = [...reactions];
  next[index] = { ...current, count, user_ids: userIds };
  return next;
}

export function replaceReactionSummary(
  reactions: MessageReaction[],
  summary: MessageReaction,
): MessageReaction[] {
  if (summary.count <= 0) {
    return reactions.filter((reaction) => reaction.emoji !== summary.emoji);
  }

  const index = reactions.findIndex((reaction) => reaction.emoji === summary.emoji);
  if (index === -1) return [...reactions, summary];

  const next = [...reactions];
  next[index] = summary;
  return next;
}

export function restoreReactionEntry(
  reactions: MessageReaction[],
  emoji: string,
  previous: MessageReaction | undefined,
): MessageReaction[] {
  if (!previous) return reactions.filter((reaction) => reaction.emoji !== emoji);
  return replaceReactionSummary(reactions, previous);
}

export function updateMessageReactions(
  messages: Record<string, ChatMessage[]>,
  roomId: string,
  messageId: string,
  updater: (reactions: MessageReaction[]) => MessageReaction[],
): Record<string, ChatMessage[]> {
  const roomMessages = messages[roomId];
  if (!roomMessages) return messages;

  const index = roomMessages.findIndex((message) => message.id === messageId);
  if (index === -1) return messages;

  const current = roomMessages[index];
  if (!current) return messages;

  const currentReactions = current.reactions ?? [];
  const nextReactions = updater(currentReactions);
  if (nextReactions === currentReactions) return messages;

  const nextRoomMessages = [...roomMessages];
  nextRoomMessages[index] = { ...current, reactions: nextReactions };
  return { ...messages, [roomId]: nextRoomMessages };
}
