import type { Room } from "livekit-client";

import { flagStateFromPayload, flagStatePayload } from "./voice";

export const SHARE_VIEWER_TOPIC = "vozzera.share-viewer";
const pendingAnnouncements = new WeakMap<Room, Map<string, Array<ReturnType<typeof setTimeout>>>>();

export function announceShareViewer(room: Room, broadcaster: string, watching: boolean): void {
  let pending = pendingAnnouncements.get(room);
  if (!pending) {
    pending = new Map();
    pendingAnnouncements.set(room, pending);
  }
  for (const timer of pending.get(broadcaster) ?? []) clearTimeout(timer);
  pending.delete(broadcaster);
  const send = () => {
    void room.localParticipant
      .publishData(flagStatePayload(watching), {
        reliable: true,
        topic: SHARE_VIEWER_TOPIC,
        destinationIdentities: [broadcaster],
      })
      .catch(() => undefined);
  };
  send();
  if (watching) {
    const timers = pending;
    timers.set(
      broadcaster,
      [1000, 3000, 5000].map((delay) =>
        setTimeout(() => {
          send();
          if (delay === 5000) timers.delete(broadcaster);
        }, delay),
      ),
    );
  }
}

export function updateShareViewers(
  viewers: Set<string>,
  identity: string,
  payload: Uint8Array,
): "join" | "leave" | null {
  const watching = flagStateFromPayload(payload);
  if (watching === null || viewers.has(identity) === watching) return null;
  if (!watching) {
    viewers.delete(identity);
    return "leave";
  }

  viewers.add(identity);
  return "join";
}
