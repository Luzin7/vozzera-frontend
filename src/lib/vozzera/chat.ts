import type { LiveProfiles } from "@/lib/vozzera/live-profiles";
import type { ChatMessage, OutboundEvent, Room, VoiceParticipant } from "@/lib/vozzera/types";
import {
  KNOWN_OUTBOUND_TYPES,
  MAX_FRAME_BYTES,
  outboundFrameSchema,
} from "@/lib/vozzera/ws-schema";
import { format, isSameDay, isValid, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";

export function appendMessage(
  messages: Record<string, ChatMessage[]>,
  message: ChatMessage,
): Record<string, ChatMessage[]> {
  const current = messages[message.roomId] ?? [];
  if (current.some((m) => m.id === message.id)) return messages;
  return { ...messages, [message.roomId]: [...current, message] };
}

export function backoffDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 15000);
}

export const SOCKET_FRAME_WATCHDOG_MS = 120_000;
export const SOCKET_PING_INTERVAL_MS = 25_000;
export const PING_FRAME = JSON.stringify({ type: "ping" });

export type FrameWatchdog = {
  touch: () => void;
  stop: () => void;
};

export function createFrameWatchdog({
  timeoutMs,
  onTimeout,
}: {
  timeoutMs: number;
  onTimeout: () => void;
}): FrameWatchdog {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
  };

  const touch = () => {
    stop();
    timer = setTimeout(() => {
      timer = null;
      onTimeout();
    }, timeoutMs);
  };

  return { touch, stop };
}

export type PingScheduler = {
  start: () => void;
  stop: () => void;
};

export function createPingScheduler({
  intervalMs,
  send,
}: {
  intervalMs: number;
  send: () => void;
}): PingScheduler {
  let timer: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  };

  const start = () => {
    stop();
    timer = setInterval(send, intervalMs);
  };

  return { start, stop };
}

export function isPongFrame(raw: MessageEvent): boolean {
  if (typeof raw.data !== "string") return false;

  try {
    return (JSON.parse(raw.data) as { type?: unknown }).type === "pong";
  } catch {
    return false;
  }
}

export function sendPingFrame(socket: Pick<WebSocket, "readyState" | "send">): void {
  if (socket.readyState !== WebSocket.OPEN) return;
  socket.send(PING_FRAME);
}

export type SocketHeartbeat = {
  open: () => void;
  frame: () => void;
  close: () => void;
};

export function createSocketHeartbeat({
  timeoutMs,
  intervalMs,
  sendPing,
  onTimeout,
}: {
  timeoutMs: number;
  intervalMs: number;
  sendPing: () => void;
  onTimeout: () => void;
}): SocketHeartbeat {
  let watchdog: FrameWatchdog | null = null;
  let ping: PingScheduler | null = null;

  const close = () => {
    watchdog?.stop();
    watchdog = null;
    ping?.stop();
    ping = null;
  };

  const open = () => {
    close();
    watchdog = createFrameWatchdog({ timeoutMs, onTimeout });
    watchdog.touch();
    ping = createPingScheduler({ intervalMs, send: sendPing });
    ping.start();
  };

  const frame = () => watchdog?.touch();

  return { open, frame, close };
}

export type ReconnectingBannerInput = {
  hasConnected: boolean;
  online: boolean;
  socketOpen: boolean;
};

export function shouldShowReconnectingBanner({
  hasConnected,
  online,
  socketOpen,
}: ReconnectingBannerInput): boolean {
  if (!hasConnected || !online || socketOpen) return false;
  return true;
}

const SESSION_REVOKED_CLOSE_CODE = 4001;

export function isSessionRevokedClose(code: number): boolean {
  return code === SESSION_REVOKED_CLOSE_CODE;
}

export function nextRoomIndex(key: string, currentIndex: number, length: number): number | null {
  if (key === "ArrowDown") return currentIndex + 1 < length ? currentIndex + 1 : 0;
  if (key === "ArrowUp") return currentIndex - 1 >= 0 ? currentIndex - 1 : length - 1;
  return null;
}

export function incrementUnread(
  unread: Record<string, number>,
  roomId: string,
): Record<string, number> {
  return { ...unread, [roomId]: (unread[roomId] ?? 0) + 1 };
}

export function clearUnread(
  unread: Record<string, number>,
  roomId: string,
): Record<string, number> {
  if (!(roomId in unread)) return unread;
  const next = { ...unread };
  delete next[roomId];
  return next;
}

const STICK_TO_BOTTOM_THRESHOLD_PX = 80;

type ScrollMetrics = Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">;

export function isNearBottom({ scrollHeight, scrollTop, clientHeight }: ScrollMetrics): boolean {
  return scrollHeight - scrollTop - clientHeight < STICK_TO_BOTTOM_THRESHOLD_PX;
}

export function anchoredScrollTop({
  scrollTop,
  previousHeight,
  height,
}: {
  scrollTop: number;
  previousHeight: number;
  height: number;
}): number {
  return scrollTop + (height - previousHeight);
}

type ListEnds = { firstId: string | undefined; lastId: string | undefined };

export function isPrepend(previous: ListEnds | null, next: ListEnds): boolean {
  if (!previous || !previous.firstId || !next.firstId) return false;
  return previous.firstId !== next.firstId && previous.lastId === next.lastId;
}

export function totalUnread(unread: Record<string, number>): number {
  return Object.values(unread).reduce((sum, count) => sum + count, 0);
}

export function firstUnreadMessageId(messages: ChatMessage[], unreadCount: number): string | null {
  if (unreadCount <= 0 || messages.length === 0) return null;
  const firstUnreadIndex = Math.max(0, messages.length - unreadCount);
  return messages[firstUnreadIndex]?.id ?? null;
}

export function firstTextRoom(rooms: Room[]): Room | undefined {
  return rooms.find((room) => !room.has_voice);
}

export function upsertRoom(rooms: Room[], room: Room): Room[] {
  if (!rooms.some((current) => current.id === room.id)) return [...rooms, room];
  return rooms.map((current) => (current.id === room.id ? { ...current, ...room } : current));
}

export function dateGroupLabelFor(timestamp: string, now = new Date()): string {
  const date = new Date(timestamp);
  if (!isValid(date)) return "";
  if (isSameDay(date, now)) return "Hoje";
  if (isSameDay(date, subDays(now, 1))) return "Ontem";
  return format(date, "d 'de' MMMM 'de' yyyy", { locale: ptBR });
}

export const ACTIVE_ROOM_STORAGE_KEY = "vozzera:active-room-id";

export type ActiveRoomStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readActiveRoomId(storage: ActiveRoomStorage | null): string | null {
  if (storage === null) return null;
  try {
    return storage.getItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeActiveRoomId(storage: ActiveRoomStorage | null, roomId: string): void {
  if (storage === null) return;
  try {
    storage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomId);
  } catch {
    // best-effort: armazenamento pode estar cheio ou desabilitado
  }
}

export function clearActiveRoomId(storage: ActiveRoomStorage | null): void {
  if (storage === null) return;
  try {
    storage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    // best-effort
  }
}

export function removeRoom<T>(state: Record<string, T>, roomId: string): Record<string, T> {
  if (!(roomId in state)) return state;
  const next = { ...state };
  delete next[roomId];
  return next;
}

export type VoicePresence = Record<string, VoiceParticipant[]>;

export function shouldNotifyRoomMessage(
  room: Room | undefined,
  presence: VoicePresence,
  userId: string | null,
): boolean {
  if (!room) return false;
  if (!room.has_voice) return true;
  return userId !== null && (presence[room.id] ?? []).some((user) => user.user_id === userId);
}

export function updateVoicePresence(
  presence: VoicePresence,
  event: Extract<OutboundEvent, { participants: VoiceParticipant[] }>,
): VoicePresence {
  const byUser = new Map<string, VoiceParticipant>();
  for (const participant of event.participants) {
    const previous = byUser.get(participant.user_id);
    if (!previous?.streaming || participant.streaming) {
      byUser.set(participant.user_id, participant);
    }
  }
  const participants = Array.from(byUser.values());

  if (participants.length === 0) return removeRoom(presence, event.room_id);
  return { ...presence, [event.room_id]: participants };
}

export type OnlineUser = {
  userId: string;
  username: string;
  online: boolean;
};
export type OnlineUsers = Record<string, OnlineUser>;

type UserIdentity = Omit<OnlineUser, "online">;

export function addOnlineUser(users: OnlineUsers, user: UserIdentity): OnlineUsers {
  const current = users[user.userId];
  if (current?.online && current.username === user.username) return users;
  return { ...users, [user.userId]: { ...user, online: true } };
}

export function removeOnlineUser(
  users: OnlineUsers,
  userId: string,
  username?: string,
): OnlineUsers {
  const current = users[userId];
  if (!current && !username) return users;
  if (current && !current.online) return users;
  return {
    ...users,
    [userId]: {
      userId,
      username: current?.username ?? username ?? "Usuário",
      online: false,
    },
  };
}

export function replaceOnlineUsers(users: OnlineUsers, onlineUsers: UserIdentity[]): OnlineUsers {
  const next = Object.fromEntries(
    Object.entries(users).map(([userId, user]) => [userId, { ...user, online: false }]),
  );
  for (const user of onlineUsers) {
    next[user.userId] = { ...user, online: true };
  }
  return next;
}

export const TYPING_START_DELAY_MS = 1500;
export const TYPING_RESEND_INTERVAL_MS = 1000;
const TYPING_STOP_DELAY_MS = 2000;
export const TYPING_EXPIRY_TICK_MS = 250;
const TYPING_START_LIFETIME_MS = TYPING_RESEND_INTERVAL_MS + TYPING_STOP_DELAY_MS;

export type TypingUser = {
  userId: string;
  username: string;
  expiresAt: number;
};

export type TypingUsers = Record<string, Record<string, TypingUser>>;

function withTypingUser(users: TypingUsers, roomId: string, user: TypingUser): TypingUsers {
  return { ...users, [roomId]: { ...(users[roomId] ?? {}), [user.userId]: user } };
}

export function updateTypingUsers(
  users: TypingUsers,
  event: Extract<OutboundEvent, { type: "typing" }>,
  currentUserId: string | null,
  now: number,
): TypingUsers {
  if (event.user_id === currentUserId) return users;

  if (event.action === "start") {
    return withTypingUser(users, event.room_id, {
      userId: event.user_id,
      username: event.username,
      expiresAt: now + TYPING_START_LIFETIME_MS,
    });
  }

  const current = users[event.room_id]?.[event.user_id];
  if (!current) return users;

  return withTypingUser(users, event.room_id, {
    ...current,
    expiresAt: now + TYPING_STOP_DELAY_MS,
  });
}

export type TypingAction = "start" | "stop";

type TypingAnnouncerOptions = {
  send: (roomId: string, action: TypingAction) => void;
  startDelayMs: number;
  resendIntervalMs: number;
};

export type TypingAnnouncer = {
  typing: (roomId: string) => void;
  stop: () => void;
};

export function createTypingAnnouncer({
  send,
  startDelayMs,
  resendIntervalMs,
}: TypingAnnouncerOptions): TypingAnnouncer {
  let currentRoomId: string | null = null;
  let startedAt = 0;
  let announcedAt: number | null = null;

  const stop = () => {
    if (announcedAt !== null && currentRoomId) send(currentRoomId, "stop");
    currentRoomId = null;
    announcedAt = null;
  };

  const typing = (roomId: string) => {
    if (currentRoomId !== roomId) {
      stop();
      currentRoomId = roomId;
      startedAt = Date.now();
      return;
    }

    const now = Date.now();
    if (now - startedAt < startDelayMs) return;
    if (announcedAt !== null && now - announcedAt < resendIntervalMs) return;

    announcedAt = now;
    send(roomId, "start");
  };

  return { typing, stop };
}

export function expireTypingUsers(users: TypingUsers, now: number): TypingUsers {
  let next = users;

  for (const [roomId, roomUsers] of Object.entries(users)) {
    for (const user of Object.values(roomUsers)) {
      if (now < user.expiresAt) continue;
      next = removeTypingUser(next, roomId, user.userId);
    }
  }

  return next;
}

function typingName(user: TypingUser, profiles: LiveProfiles): string {
  return profiles[user.userId]?.displayName.trim() || user.username;
}

export function typingIndicatorText(
  users: TypingUser[],
  profiles: LiveProfiles = {},
): string | null {
  const [first, second] = users.map((user) => typingName(user, profiles));
  if (!first) return null;
  if (!second) return `${first} está digitando`;
  if (users.length === 2) return `${first} e ${second} estão digitando`;
  return "Várias pessoas estão digitando";
}

export function removeTypingUser(users: TypingUsers, roomId: string, userId: string): TypingUsers {
  const roomUsers = users[roomId];
  if (!roomUsers || !(userId in roomUsers)) return users;

  const nextRoomUsers = { ...roomUsers };
  delete nextRoomUsers[userId];
  if (Object.keys(nextRoomUsers).length === 0) return removeRoom(users, roomId);
  return { ...users, [roomId]: nextRoomUsers };
}

const loggedUnknownTypes = new Set<string>();

function unknownFrameType(json: unknown): string | null {
  if (typeof json !== "object" || json === null) return null;
  const { v, type } = json as { v?: unknown; type?: unknown };
  if (v !== 1 || typeof type !== "string") return null;
  return KNOWN_OUTBOUND_TYPES.has(type) ? null : type;
}

function logUnknownTypeOnce(type: string): void {
  if (loggedUnknownTypes.has(type)) return;
  loggedUnknownTypes.add(type);
  console.debug(`Evento WebSocket ignorado: ${type}`);
}

export function parseFrame(raw: MessageEvent): OutboundEvent | null {
  const data = raw.data;

  if (typeof data !== "string") {
    throw new WebSocketProtocolError("O servidor enviou um frame WebSocket que não é texto.");
  }

  if (data.length > MAX_FRAME_BYTES) {
    throw new WebSocketProtocolError("O servidor enviou um frame WebSocket grande demais.");
  }

  try {
    const json: unknown = JSON.parse(data);
    const unknownType = unknownFrameType(json);
    if (unknownType !== null) {
      logUnknownTypeOnce(unknownType);
      return null;
    }
    return outboundFrameSchema.parse(json);
  } catch {
    throw new WebSocketProtocolError("O servidor enviou um evento WebSocket incompatível.");
  }
}

export class WebSocketProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebSocketProtocolError";
  }
}
