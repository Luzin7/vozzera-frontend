import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { liveReplyTarget } from "@/lib/vozzera/reply-target";
import type { ChatMessage } from "@/lib/vozzera/types";

type ReplyTargetStore = readonly [ChatMessage | null, Dispatch<SetStateAction<ChatMessage | null>>];

const ReplyTargetContext = createContext<ReplyTargetStore | null>(null);

export function ReplyTargetProvider({ children }: Readonly<{ children: ReactNode }>) {
  const store = useState<ChatMessage | null>(null);

  return createElement(ReplyTargetContext.Provider, { value: store }, children);
}

export function useReplyTarget(roomId: string | null, messages: ChatMessage[]) {
  const sharedStore = useContext(ReplyTargetContext);
  const localStore = useState<ChatMessage | null>(null);
  const [target, setTarget] = sharedStore ?? localStore;
  const replyingTo = liveReplyTarget(target, roomId, messages);
  const startReply = useCallback((message: ChatMessage) => setTarget(message), [setTarget]);
  const cancelReply = useCallback(() => setTarget(null), [setTarget]);
  const stale = target !== null && replyingTo === null;

  useEffect(() => {
    if (!stale) return;
    setTarget(null);
  }, [stale, setTarget]);

  return { replyingTo, startReply, cancelReply };
}
