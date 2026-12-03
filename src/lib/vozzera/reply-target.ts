import type { ChatMessage } from "@/lib/vozzera/types";

export function liveReplyTarget(
  target: ChatMessage | null,
  roomId: string | null,
  messages: ChatMessage[],
): ChatMessage | null {
  if (!target) return null;
  if (target.roomId !== roomId) return null;
  return messages.find((message) => message.id === target.id) ?? null;
}

export function shouldCancelReplyOnKey({
  key,
  isComposing,
  replying,
}: {
  key: string;
  isComposing: boolean;
  replying: boolean;
}): boolean {
  if (isComposing) return false;
  if (!replying) return false;
  return key === "Escape";
}
