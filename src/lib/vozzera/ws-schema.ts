import { z } from "zod";

import type { AwayCommand } from "@/lib/vozzera/away-intent";
import {
  MAX_MESSAGE_LENGTH,
  type InboundEvent,
  type InboundEventType,
  type OutboundEvent,
  type VoiceLeave,
} from "@/lib/vozzera/types";

export const MAX_FRAME_BYTES = MAX_MESSAGE_LENGTH + 4096;

export function inboundFrame(
  type: InboundEventType,
  roomId: string,
  content?: string,
  replyToMessageId?: string,
  attachmentIds?: string[],
): InboundEvent {
  const data: InboundEvent["data"] = { room_id: roomId };
  if (content !== undefined) data.content = content;
  if (replyToMessageId) data.reply_to_message_id = replyToMessageId;
  if (attachmentIds?.length) data.attachment_ids = attachmentIds;

  return {
    v: 1,
    type,
    topic: `room:${roomId}`,
    ts: new Date().toISOString(),
    data,
  };
}

export function voiceLeaveFrame({ roomId, sid }: VoiceLeave): InboundEvent {
  return {
    v: 1,
    type: "voice.leave",
    topic: `room:${roomId}`,
    ts: new Date().toISOString(),
    data: { room_id: roomId, sid },
  };
}

export function awayFrame(command: AwayCommand): InboundEvent {
  const ts = new Date().toISOString();
  if (command.type === "leave") {
    return { v: 1, type: "voice.away.leave", topic: "__presence__", ts, data: {} };
  }

  const { roomId, reason } = command.intent;
  return {
    v: 1,
    type: "voice.away.enter",
    topic: `room:${roomId}`,
    ts,
    data: { room_id: roomId, reason },
  };
}

export function dmMessageFrame(
  conversationId: string,
  content: string,
  replyToMessageId?: string,
  attachmentIds?: string[],
): InboundEvent {
  const data: InboundEvent["data"] = { conversation_id: conversationId, content };
  if (replyToMessageId) data.reply_to_message_id = replyToMessageId;
  if (attachmentIds?.length) data.attachment_ids = attachmentIds;

  return {
    v: 1,
    type: "dm.message",
    topic: `dm:${conversationId}`,
    ts: new Date().toISOString(),
    data,
  };
}

export function dmTypingFrame(conversationId: string, action: "start" | "stop"): InboundEvent {
  return {
    v: 1,
    type: action === "start" ? "dm.typing.start" : "dm.typing.stop",
    topic: `dm:${conversationId}`,
    ts: new Date().toISOString(),
    data: { conversation_id: conversationId },
  };
}

const uuid = z.string().uuid();
const roomTopic = z
  .string()
  .regex(/^room:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const userTopic = z
  .string()
  .regex(/^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const timestamp = z.string().datetime({ offset: true });

const knownOutboundTypes = new Set<string>();
export const KNOWN_OUTBOUND_TYPES: ReadonlySet<string> = knownOutboundTypes;

const envelope = <Type extends string, Topic extends z.ZodType<string>, Data extends z.ZodTypeAny>(
  type: Type,
  topic: Topic,
  data: Data,
) => {
  knownOutboundTypes.add(type);
  return z.object({
    v: z.literal(1),
    type: z.literal(type),
    topic,
    ts: timestamp,
    data,
  });
};

const roomData = z.object({
  id: uuid,
  name: z.string(),
  has_voice: z.boolean(),
  staff_only: z.boolean(),
  created_at: timestamp,
});

const roomDeletedData = z.object({ id: uuid, is_mod: z.boolean() });

const replyPreview = z.object({
  id: uuid,
  username: z.string(),
  content: z.string(),
});

const reactionSummary = z.object({
  emoji: z.string(),
  count: z.number(),
  user_ids: z.array(uuid),
});

const messageCreatedData = z.object({
  id: uuid,
  room_id: uuid,
  user_id: uuid,
  username: z.string(),
  display_name: z.string().optional(),
  avatar_url: z.string().optional(),
  content: z.string(),
  created_at: timestamp,
  reply_to: replyPreview.nullable().default(null),
  attachments: z
    .array(
      z.object({
        id: uuid,
        content_type: z.string(),
        size_bytes: z.number(),
        url: z.string().url(),
        url_expires_at: timestamp,
      }),
    )
    .default([]),
  reactions: z.array(reactionSummary).default([]),
});

const reactionData = z.object({
  message_id: uuid,
  emoji: z.string(),
  user_id: uuid,
  username: z.string(),
  count: z.number(),
});

const messageUpdatedData = z.object({
  content_id: uuid,
  room_id: uuid,
  user_id: uuid,
  content: z.string(),
});

const messageDeletedData = z.object({
  content_id: uuid,
  room_id: uuid,
  user_id: uuid,
  is_mod: z.boolean(),
});

const typingData = z.object({ user_id: uuid, username: z.string() });
const participant = z.object({
  sid: z.string(),
  user_id: z.string(),
  username: z.string(),
  streaming: z.boolean().optional(),
});

function roomIdFromTopic(topic: string): string {
  return topic.slice("room:".length);
}

const roomChangedFrame = z
  .union([
    envelope("room.created", z.string(), roomData),
    envelope("room.updated", z.string(), roomData),
  ])
  .transform((frame): OutboundEvent => ({
    type: "room",
    action: frame.type === "room.created" ? "created" : "updated",
    id: frame.data.id,
    name: frame.data.name,
    has_voice: frame.data.has_voice,
    staff_only: frame.data.staff_only,
    created_at: frame.data.created_at,
  }));

const roomDeletedFrame = envelope("room.deleted", roomTopic, roomDeletedData).transform(
  (frame): OutboundEvent => ({ type: "room", action: "deleted", id: frame.data.id }),
);

const messageCreatedFrame = envelope("message.created", roomTopic, messageCreatedData).transform(
  (frame): OutboundEvent => ({ type: "message", action: "created", ...frame.data }),
);

const messageUpdatedFrame = envelope("message.updated", roomTopic, messageUpdatedData).transform(
  (frame): OutboundEvent => ({
    type: "message",
    action: "updated",
    id: frame.data.content_id,
    room_id: frame.data.room_id,
    user_id: frame.data.user_id,
    content: frame.data.content,
    updated_at: frame.ts,
  }),
);

const messageDeletedFrame = envelope("message.deleted", roomTopic, messageDeletedData).transform(
  (frame): OutboundEvent => ({
    type: "message",
    action: "deleted",
    id: frame.data.content_id,
    room_id: frame.data.room_id,
    user_id: frame.data.user_id,
    updated_at: frame.ts,
  }),
);

const reactionFrame = z
  .union([
    envelope("reaction_added", roomTopic, reactionData),
    envelope("reaction_removed", roomTopic, reactionData),
  ])
  .transform((frame): OutboundEvent => ({
    type: "reaction",
    action: frame.type === "reaction_added" ? "added" : "removed",
    room_id: roomIdFromTopic(frame.topic),
    message_id: frame.data.message_id,
    emoji: frame.data.emoji,
    user_id: frame.data.user_id,
    username: frame.data.username,
    count: frame.data.count,
  }));

const typingFrame = z
  .union([
    envelope("typing.start", roomTopic, typingData),
    envelope("typing.stop", roomTopic, typingData),
  ])
  .transform((frame): OutboundEvent => ({
    type: "typing",
    action: frame.type === "typing.start" ? "start" : "stop",
    room_id: roomIdFromTopic(frame.topic),
    user_id: frame.data.user_id,
    username: frame.data.username,
  }));

const presenceFrame = z
  .union([
    envelope("voice.presence.joined", roomTopic, z.array(participant)),
    envelope("voice.presence.left", roomTopic, z.array(participant)),
    envelope("voice.presence.snapshot", roomTopic, z.array(participant)),
  ])
  .transform((frame): OutboundEvent => ({
    type: frame.type,
    room_id: roomIdFromTopic(frame.topic),
    participants: frame.data,
  }));

const awayEntry = z.object({ user_id: uuid, username: z.string(), since: timestamp });

const awaySnapshotFrame = envelope("voice.away.snapshot", roomTopic, z.array(awayEntry)).transform(
  (frame): OutboundEvent => ({
    type: "voice.away.snapshot",
    room_id: roomIdFromTopic(frame.topic),
    away: frame.data.map((entry) => ({
      userId: entry.user_id,
      username: entry.username,
      since: entry.since,
    })),
  }),
);

const awayEndedFrame = envelope(
  "voice.away.ended",
  roomTopic,
  z.object({ user_id: uuid, reason: z.enum(["room_empty", "returned", "connection_closed"]) }),
).transform((frame): OutboundEvent => ({
  type: "voice.away.ended",
  room_id: roomIdFromTopic(frame.topic),
  user_id: frame.data.user_id,
  reason: frame.data.reason,
}));

const awayResyncFrame = envelope(
  "voice.away.resync",
  z.literal("__presence__"),
  z.object({}).passthrough(),
).transform((): OutboundEvent => ({ type: "voice.away.resync" }));

const sessionSnapshotFrame = envelope(
  "voice.session.snapshot",
  roomTopic,
  z.object({ started_at: timestamp.nullable() }),
).transform((frame): OutboundEvent => ({
  type: "voice.session.snapshot",
  room_id: roomIdFromTopic(frame.topic),
  started_at: frame.data.started_at,
  server_ts: frame.ts,
}));

const systemErrorFrame = envelope(
  "system.error",
  z.string(),
  z.object({ error: z.string() }),
).transform((frame): OutboundEvent => ({ type: "error", error: frame.data.error }));

const presenceTopic = z.literal("__presence__");
const presenceUserData = z.object({ user_id: z.string(), username: z.string() });

const profileUpdatedFrame = envelope(
  "user.profile.updated",
  presenceTopic,
  z.object({
    user_id: uuid,
    username: z.string(),
    display_name: z.string(),
    avatar_url: z.string(),
    status_text: z.string(),
    bio: z.string().optional(),
  }),
).transform((frame): OutboundEvent => ({
  type: "user.profile.updated",
  userId: frame.data.user_id,
  username: frame.data.username,
  displayName: frame.data.display_name,
  avatarURL: frame.data.avatar_url,
  statusText: frame.data.status_text,
  ...(frame.data.bio !== undefined && { bio: frame.data.bio }),
}));

const userOnlineFrame = envelope("user.online", presenceTopic, presenceUserData).transform(
  (frame): OutboundEvent => ({
    type: "user.online",
    userId: frame.data.user_id,
    username: frame.data.username,
  }),
);

const userOfflineFrame = envelope("user.offline", presenceTopic, presenceUserData).transform(
  (frame): OutboundEvent => ({
    type: "user.offline",
    userId: frame.data.user_id,
    username: frame.data.username,
  }),
);

const presenceSnapshotFrame = envelope(
  "presence.snapshot",
  presenceTopic,
  z.object({
    online: z.number(),
    offline: z.number(),
    total: z.number(),
    online_users: z.array(presenceUserData).optional(),
    offline_users: z.array(presenceUserData).optional(),
  }),
).transform((frame): OutboundEvent => ({
  type: "presence.snapshot",
  online: frame.data.online,
  offline: frame.data.offline,
  total: frame.data.total,
  online_users: (frame.data.online_users ?? []).map((u) => ({
    userId: u.user_id,
    username: u.username,
  })),
  offline_users: (frame.data.offline_users ?? []).map((u) => ({
    userId: u.user_id,
    username: u.username,
  })),
}));

const dmReactionSummary = z.object({
  emoji: z.string(),
  count: z.number(),
  user_ids: z.array(uuid).default([]),
});

const dmMessageCreatedData = z.object({
  id: uuid,
  conversation_id: uuid,
  user_id: uuid,
  username: z.string(),
  display_name: z.string().optional(),
  avatar_url: z.string().optional(),
  content: z.string(),
  created_at: timestamp,
  reply_to: replyPreview.nullable().default(null),
  reactions: z.array(dmReactionSummary).nullable().optional(),
  attachments: z
    .array(
      z.object({
        id: uuid,
        content_type: z.string(),
        size_bytes: z.number(),
        url: z.string().url(),
        url_expires_at: timestamp,
      }),
    )
    .nullable()
    .optional(),
});

const dmMessageUpdatedData = z.object({
  content_id: uuid,
  conversation_id: uuid,
  user_id: uuid,
  content: z.string(),
});

const dmMessageDeletedData = z.object({
  content_id: uuid,
  conversation_id: uuid,
  user_id: uuid,
});

const dmReactionData = z.object({
  conversation_id: uuid,
  message_id: uuid,
  emoji: z.string(),
  user_id: uuid,
  username: z.string(),
  count: z.number(),
});

const dmTypingData = z.object({
  conversation_id: uuid,
  user_id: uuid,
  username: z.string(),
});

const dmMessageCreatedFrame = envelope(
  "dm.message.created",
  userTopic,
  dmMessageCreatedData,
).transform((frame): OutboundEvent => ({
  type: "dm.message.created",
  id: frame.data.id,
  conversation_id: frame.data.conversation_id,
  user_id: frame.data.user_id,
  username: frame.data.username,
  display_name: frame.data.display_name,
  avatar_url: frame.data.avatar_url,
  content: frame.data.content,
  created_at: frame.data.created_at,
  reply_to: frame.data.reply_to,
  reactions: frame.data.reactions ?? [],
  attachments: frame.data.attachments ?? [],
}));

const dmMessageUpdatedFrame = envelope(
  "dm.message.updated",
  userTopic,
  dmMessageUpdatedData,
).transform((frame): OutboundEvent => ({
  type: "dm.message.updated",
  id: frame.data.content_id,
  conversation_id: frame.data.conversation_id,
  user_id: frame.data.user_id,
  content: frame.data.content,
  updated_at: frame.ts,
}));

const dmMessageDeletedFrame = envelope(
  "dm.message.deleted",
  userTopic,
  dmMessageDeletedData,
).transform((frame): OutboundEvent => ({
  type: "dm.message.deleted",
  id: frame.data.content_id,
  conversation_id: frame.data.conversation_id,
  user_id: frame.data.user_id,
}));

const dmReactionFrame = z
  .union([
    envelope("dm.reaction_added", userTopic, dmReactionData),
    envelope("dm.reaction_removed", userTopic, dmReactionData),
  ])
  .transform((frame): OutboundEvent => ({
    type: frame.type,
    conversation_id: frame.data.conversation_id,
    message_id: frame.data.message_id,
    emoji: frame.data.emoji,
    user_id: frame.data.user_id,
    username: frame.data.username,
    count: frame.data.count,
  }));

const dmTypingFrameSchema = z
  .union([
    envelope("dm.typing.start", userTopic, dmTypingData),
    envelope("dm.typing.stop", userTopic, dmTypingData),
  ])
  .transform((frame): OutboundEvent => ({
    type: "dm.typing",
    action: frame.type === "dm.typing.start" ? "start" : "stop",
    conversation_id: frame.data.conversation_id,
    user_id: frame.data.user_id,
    username: frame.data.username,
  }));

export const outboundFrameSchema = z.union([
  roomChangedFrame,
  roomDeletedFrame,
  messageCreatedFrame,
  messageUpdatedFrame,
  messageDeletedFrame,
  reactionFrame,
  typingFrame,
  dmMessageCreatedFrame,
  dmMessageUpdatedFrame,
  dmMessageDeletedFrame,
  dmReactionFrame,
  dmTypingFrameSchema,
  presenceFrame,
  profileUpdatedFrame,
  userOnlineFrame,
  userOfflineFrame,
  presenceSnapshotFrame,
  awaySnapshotFrame,
  awayEndedFrame,
  awayResyncFrame,
  sessionSnapshotFrame,
  systemErrorFrame,
]);
