export type Room = {
  id: string;
  name: string;
  created_by: string | null;
  has_voice: boolean;
  staff_only: boolean;
  created_at: string;
  updated_at?: string | null;
};

export type UserRole = "user" | "mod" | "admin";

export type CurrentUser = {
  id: string;
  username: string;
  role: UserRole;
  email: string;
  display_name?: string;
  bio?: string;
  status_text?: string;
  avatar_url?: string;
};

export type UpdateEmailResponse = {
  message: string;
  email: string;
};

export type ReplyPreview = {
  id: string;
  username: string;
  content: string;
};

export type MessageReaction = {
  emoji: string;
  count: number;
  user_ids: string[];
};

export type ChatAttachment = {
  id: string;
  content_type: string;
  size_bytes: number;
  url: string;
  url_expires_at: string;
};

export type HistoryMessage = {
  id: string;
  content: string;
  created_at: string;
  updated_at?: string;
  user_id: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  reply_to?: ReplyPreview | null;
  attachments?: ChatAttachment[];
  reactions?: MessageReaction[];
};

export type DMReaction = {
  emoji: string;
  count: number;
  user_ids: string[];
};

export type DMPeer = {
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string;
};

export type DMLastMessage = {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
};

export type DMConversation = {
  id: string;
  peer: DMPeer;
  last_message: DMLastMessage | null;
  last_message_at: string | null;
  created_at: string;
};

export type LoginResponse = {
  message: string;
  id: string;
  username: string;
};

export type RegisterResponse = {
  message: string;
  id: string;
};

export type RegisterRequest = {
  username: string;
  password: string;
  email: string;
  inviteCode: string;
};

export type InboundEventType =
  | "room.subscribe"
  | "room.unsubscribe"
  | "message"
  | "typing.start"
  | "typing.stop"
  | "dm.message"
  | "dm.typing.start"
  | "dm.typing.stop"
  | "voice.away.enter"
  | "voice.away.leave"
  | "voice.leave";

export type InboundEvent = {
  v: 1;
  type: InboundEventType;
  topic: string;
  ts: string;
  data: {
    room_id?: string;
    conversation_id?: string;
    sid?: string;
    content?: string;
    reply_to_message_id?: string;
    attachment_ids?: string[];
    reason?: "idle" | "connection";
  };
};

export type VoiceLeave = { roomId: string; sid: string };

export type AwayEntry = { userId: string; username: string; since: string };

export type AwayEndedReason = "room_empty" | "returned" | "connection_closed";

export type VoiceParticipant = {
  sid: string;
  user_id: string;
  username: string;
  streaming?: boolean | undefined;
};

export type OutboundEvent =
  | {
      type: "room";
      action: "created" | "updated";
      id: string;
      name: string;
      has_voice: boolean;
      staff_only: boolean;
      created_at: string;
    }
  | {
      type: "room";
      action: "deleted";
      id: string;
    }
  | {
      type: "message";
      action: "created";
      id: string;
      room_id: string;
      user_id: string;
      username: string;
      display_name?: string | undefined;
      avatar_url?: string | undefined;
      content: string;
      created_at: string;
      updated_at?: string;
      reply_to?: ReplyPreview | null;
      attachments?: ChatAttachment[];
      reactions?: MessageReaction[];
    }
  | {
      type: "reaction";
      action: "added" | "removed";
      room_id: string;
      message_id: string;
      emoji: string;
      user_id: string;
      username: string;
      count: number;
    }
  | {
      type: "message";
      action: "updated";
      id: string;
      room_id: string;
      user_id: string;
      content: string;
      updated_at?: string;
    }
  | {
      type: "message";
      action: "deleted";
      id: string;
      room_id: string;
      user_id: string;
      updated_at?: string;
    }
  | {
      type: "user.profile.updated";
      userId: string;
      username: string;
      displayName: string;
      avatarURL: string;
      statusText: string;
      bio?: string;
    }
  | {
      type: "user.online";
      userId: string;
      username: string;
    }
  | {
      type: "user.offline";
      userId: string;
      username: string;
    }
  | {
      type: "presence.snapshot";
      online: number;
      offline: number;
      total: number;
      online_users: Array<{ userId: string; username: string }>;
      offline_users?: Array<{ userId: string; username: string }>;
    }
  | {
      type: "typing";
      action: "start" | "stop";
      room_id: string;
      user_id: string;
      username: string;
    }
  | {
      type: "error";
      error: string;
    }
  | {
      type: "voice.presence.joined" | "voice.presence.left" | "voice.presence.snapshot";
      room_id: string;
      participants: VoiceParticipant[];
    }
  | {
      type: "voice.away.snapshot";
      room_id: string;
      away: AwayEntry[];
    }
  | {
      type: "voice.away.ended";
      room_id: string;
      user_id: string;
      reason: AwayEndedReason;
    }
  | {
      type: "voice.away.resync";
    }
  | {
      type: "voice.session.snapshot";
      room_id: string;
      started_at: string | null;
      server_ts: string;
    }
  | {
      type: "dm.message.created";
      id: string;
      conversation_id: string;
      user_id: string;
      username: string;
      display_name?: string | undefined;
      avatar_url?: string | undefined;
      content: string;
      created_at: string;
      reply_to?: ReplyPreview | null;
      reactions?: DMReaction[];
      attachments?: ChatAttachment[];
    }
  | {
      type: "dm.message.updated";
      id: string;
      conversation_id: string;
      user_id: string;
      content: string;
      updated_at: string;
    }
  | {
      type: "dm.message.deleted";
      id: string;
      conversation_id: string;
      user_id: string;
    }
  | {
      type: "dm.reaction_added" | "dm.reaction_removed";
      conversation_id: string;
      message_id: string;
      emoji: string;
      user_id: string;
      username: string;
      count: number;
    }
  | {
      type: "dm.typing";
      action: "start" | "stop";
      conversation_id: string;
      user_id: string;
      username: string;
    };

export const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

export type PresenceSnapshot = {
  online: number;
  offline: number;
  total: number;
  online_users?: Array<{
    user_id: string;
    username: string;
    display_name?: string;
    avatar_url?: string;
    status_text?: string;
  }>;
  offline_users?: Array<{
    user_id: string;
    username: string;
    display_name?: string;
    avatar_url?: string;
    status_text?: string;
  }>;
};

export type VoiceTokenResponse = {
  token: string;
  url: string;
  room_name: string;
};

export type ChatMessage = {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  displayName?: string;
  avatarURL?: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  replyTo: ReplyPreview | null;
  attachments?: ChatAttachment[];
  reactions?: MessageReaction[];
};

export const fromHistory = (m: HistoryMessage, roomId: string): ChatMessage => ({
  id: m.id,
  roomId,
  userId: m.user_id,
  username: m.username,
  displayName: m.display_name ?? "",
  avatarURL: m.avatar_url ?? "",
  content: m.content,
  createdAt: m.created_at,
  updatedAt: m.updated_at ?? "",
  replyTo: m.reply_to ?? null,
  attachments: m.attachments ?? [],
  reactions: m.reactions ?? [],
});

export const fromEvent = (
  e: Extract<OutboundEvent, { type: "message"; action: "created" }>,
): ChatMessage => ({
  id: e.id,
  roomId: e.room_id,
  userId: e.user_id,
  username: e.username,
  displayName: e.display_name ?? "",
  avatarURL: e.avatar_url ?? "",
  content: e.content,
  createdAt: e.created_at,
  updatedAt: e.updated_at ?? "",
  replyTo: e.reply_to ?? null,
  attachments: e.attachments ?? [],
  reactions: e.reactions ?? [],
});

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_ROOM_NAME_LENGTH = 100;
export const MAX_USERNAME_LENGTH = 50;
export const MAX_LOGIN_IDENTIFIER_LENGTH = 254;
export const MIN_PASSWORD_LENGTH = 8;
