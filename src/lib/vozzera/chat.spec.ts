import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACTIVE_ROOM_STORAGE_KEY,
  addOnlineUser,
  appendMessage,
  backoffDelay,
  clearActiveRoomId,
  createFrameWatchdog,
  createPingScheduler,
  createSocketHeartbeat,
  createTypingAnnouncer,
  dateGroupLabelFor,
  expireTypingUsers,
  firstTextRoom,
  firstUnreadMessageId,
  isNearBottom,
  anchoredScrollTop,
  isPrepend,
  isPongFrame,
  isSessionRevokedClose,
  nextRoomIndex,
  parseFrame,
  PING_FRAME,
  readActiveRoomId,
  removeOnlineUser,
  removeRoom,
  removeTypingUser,
  replaceOnlineUsers,
  sendPingFrame,
  shouldShowReconnectingBanner,
  SOCKET_FRAME_WATCHDOG_MS,
  SOCKET_PING_INTERVAL_MS,
  typingIndicatorText,
  updateTypingUsers,
  updateVoicePresence,
  upsertRoom,
  writeActiveRoomId,
} from "@/lib/vozzera/chat";
import type { ChatMessage, Room } from "@/lib/vozzera/types";
import { KNOWN_OUTBOUND_TYPES, MAX_FRAME_BYTES } from "@/lib/vozzera/ws-schema";
import type { ActiveRoomStorage, TypingUsers } from "@/lib/vozzera/chat";

function message(id: string, roomId = "r1"): ChatMessage {
  return {
    id,
    roomId,
    userId: "u1",
    username: "luan",
    content: "oi",
    createdAt: "2026-08-13T00:00:00Z",
    updatedAt: "",
    replyTo: null,
  };
}

describe("appendMessage", () => {
  it("adds a new message to the room list", () => {
    expect(appendMessage({}, message("a"))).toEqual({ r1: [message("a")] });
  });

  it("keeps earlier messages intact", () => {
    const state = { r1: [message("a")] };
    expect(appendMessage(state, message("b"))).toEqual({ r1: [message("a"), message("b")] });
  });

  it("deduplicates by id without mutating", () => {
    const state = { r1: [message("a")] };
    expect(appendMessage(state, message("a"))).toBe(state);
  });
});

describe("backoffDelay", () => {
  it("grows exponentially", () => {
    expect(backoffDelay(0)).toBe(1000);
    expect(backoffDelay(1)).toBe(2000);
    expect(backoffDelay(2)).toBe(4000);
  });

  it("caps at 15 seconds", () => {
    expect(backoffDelay(10)).toBe(15000);
  });
});

describe("firstTextRoom", () => {
  const rooms: Room[] = [
    { id: "v1", name: "voz", created_by: null, has_voice: true, staff_only: false, created_at: "" },
    {
      id: "t1",
      name: "geral",
      created_by: null,
      has_voice: false,
      staff_only: false,
      created_at: "",
    },
  ];

  it("returns the first room without voice", () => {
    expect(firstTextRoom(rooms)?.id).toBe("t1");
  });

  it("returns undefined when there is no text room", () => {
    expect(firstTextRoom(rooms.filter((room) => room.has_voice))).toBeUndefined();
  });
});

describe("dateGroupLabelFor", () => {
  const now = new Date(2026, 7, 21, 12);

  it("labels messages from today", () => {
    expect(dateGroupLabelFor(new Date(2026, 7, 21, 8).toISOString(), now)).toBe("Hoje");
  });

  it("labels messages from yesterday", () => {
    expect(dateGroupLabelFor(new Date(2026, 7, 20, 23).toISOString(), now)).toBe("Ontem");
  });

  it("formats older dates in pt-BR", () => {
    expect(dateGroupLabelFor(new Date(2026, 6, 15, 10).toISOString(), now)).toBe(
      "15 de julho de 2026",
    );
  });

  it("returns an empty label for an invalid timestamp", () => {
    expect(dateGroupLabelFor("invalid", now)).toBe("");
  });
});

describe("firstUnreadMessageId", () => {
  const messages = [message("a"), message("b"), message("c")];

  it("returns the first message inside the unread tail", () => {
    expect(firstUnreadMessageId(messages, 2)).toBe("b");
  });

  it("uses the first loaded message when the unread count exceeds the history", () => {
    expect(firstUnreadMessageId(messages, 10)).toBe("a");
  });

  it("returns null without unread or loaded messages", () => {
    expect(firstUnreadMessageId(messages, 0)).toBeNull();
    expect(firstUnreadMessageId([], 2)).toBeNull();
  });
});

describe("nextRoomIndex", () => {
  it("moves down and wraps to the first", () => {
    expect(nextRoomIndex("ArrowDown", 0, 3)).toBe(1);
    expect(nextRoomIndex("ArrowDown", 2, 3)).toBe(0);
  });

  it("moves up and wraps to the last", () => {
    expect(nextRoomIndex("ArrowUp", 2, 3)).toBe(1);
    expect(nextRoomIndex("ArrowUp", 0, 3)).toBe(2);
  });

  it("returns null for other keys", () => {
    expect(nextRoomIndex("Enter", 0, 3)).toBeNull();
  });
});

describe("room state", () => {
  const room: Room = {
    id: "r1",
    name: "geral",
    created_by: null,
    has_voice: false,
    staff_only: false,
    created_at: "",
  };

  it("adds and updates a room without duplicating it", () => {
    expect(upsertRoom([], room)).toEqual([room]);
    expect(upsertRoom([room], { ...room, name: "bate-papo" })).toEqual([
      { ...room, name: "bate-papo" },
    ]);
  });

  it("removes the state owned by a deleted room", () => {
    expect(removeRoom({ r1: [message("a")], r2: [message("b", "r2")] }, "r1")).toEqual({
      r2: [message("b", "r2")],
    });
  });
});

function memoryStorage(): ActiveRoomStorage {
  const values = new Map<string, string>();

  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe("readActiveRoomId", () => {
  it("returns null when nothing is stored", () => {
    expect(readActiveRoomId(memoryStorage())).toBeNull();
  });

  it("returns the stored room id", () => {
    const storage = memoryStorage();
    storage.setItem(ACTIVE_ROOM_STORAGE_KEY, "r1");

    expect(readActiveRoomId(storage)).toBe("r1");
  });

  it("returns null when storage is unavailable", () => {
    expect(readActiveRoomId(null)).toBeNull();
  });
});

describe("writeActiveRoomId", () => {
  it("stores the room id", () => {
    const storage = memoryStorage();
    writeActiveRoomId(storage, "r1");

    expect(storage.getItem(ACTIVE_ROOM_STORAGE_KEY)).toBe("r1");
  });

  it("does nothing when storage is unavailable", () => {
    expect(() => writeActiveRoomId(null, "r1")).not.toThrow();
  });
});

describe("clearActiveRoomId", () => {
  it("removes the stored room id", () => {
    const storage = memoryStorage();
    storage.setItem(ACTIVE_ROOM_STORAGE_KEY, "r1");
    clearActiveRoomId(storage);

    expect(storage.getItem(ACTIVE_ROOM_STORAGE_KEY)).toBeNull();
  });

  it("does nothing when storage is unavailable", () => {
    expect(() => clearActiveRoomId(null)).not.toThrow();
  });
});

const wsRoomId = "00000000-0000-4000-8000-000000000001";
const wsMessageId = "00000000-0000-4000-8000-000000000002";
const wsUserId = "00000000-0000-4000-8000-000000000003";
const wsTimestamp = "2026-08-13T00:00:00Z";

function messageEvent(data: unknown): MessageEvent {
  return { data: JSON.stringify(data) } as MessageEvent;
}

describe("parseFrame", () => {
  it("parses a valid json frame", () => {
    const raw = messageEvent({
      v: 1,
      type: "message.created",
      topic: `room:${wsRoomId}`,
      ts: wsTimestamp,
      data: {
        id: wsMessageId,
        room_id: wsRoomId,
        user_id: wsUserId,
        username: "luan",
        content: "oi",
        created_at: wsTimestamp,
        reply_to: null,
      },
    });
    expect(parseFrame(raw)?.type).toBe("message");
  });

  it("parses an updated frame without username and created_at", () => {
    const raw = messageEvent({
      v: 1,
      type: "message.updated",
      topic: `room:${wsRoomId}`,
      ts: wsTimestamp,
      data: {
        content_id: wsMessageId,
        room_id: wsRoomId,
        user_id: wsUserId,
        content: "oi editado",
      },
    });
    const event = parseFrame(raw);
    expect(event).toMatchObject({ action: "updated", content: "oi editado" });
  });

  it("parses room.created on the global app:rooms topic", () => {
    const created = messageEvent({
      v: 1,
      type: "room.created",
      topic: "app:rooms",
      ts: wsTimestamp,
      data: {
        id: wsRoomId,
        name: "nova-sala",
        has_voice: true,
        staff_only: false,
        created_at: wsTimestamp,
      },
    });

    expect(parseFrame(created)).toMatchObject({
      type: "room",
      action: "created",
      id: wsRoomId,
      name: "nova-sala",
      has_voice: true,
      staff_only: false,
      created_at: wsTimestamp,
    });
  });

  it("parses room.created on any topic", () => {
    const created = messageEvent({
      v: 1,
      type: "room.created",
      topic: `room:${wsRoomId}`,
      ts: wsTimestamp,
      data: {
        id: wsRoomId,
        name: "outra",
        has_voice: false,
        staff_only: false,
        created_at: wsTimestamp,
      },
    });

    expect(parseFrame(created)).toMatchObject({
      type: "room",
      action: "created",
      id: wsRoomId,
      created_at: wsTimestamp,
    });
  });

  it("parses room.updated on the per-room topic", () => {
    const updated = messageEvent({
      v: 1,
      type: "room.updated",
      topic: `room:${wsRoomId}`,
      ts: wsTimestamp,
      data: {
        id: wsRoomId,
        name: "geral",
        has_voice: false,
        staff_only: true,
        created_at: wsTimestamp,
      },
    });

    expect(parseFrame(updated)).toMatchObject({
      type: "room",
      action: "updated",
      id: wsRoomId,
      name: "geral",
      staff_only: true,
      created_at: wsTimestamp,
    });
  });

  it("parses room.updated on the global app:rooms topic", () => {
    const updated = messageEvent({
      v: 1,
      type: "room.updated",
      topic: "app:rooms",
      ts: wsTimestamp,
      data: {
        id: wsRoomId,
        name: "global-update",
        has_voice: true,
        staff_only: true,
        created_at: wsTimestamp,
      },
    });

    expect(parseFrame(updated)).toMatchObject({
      type: "room",
      action: "updated",
      id: wsRoomId,
      name: "global-update",
      created_at: wsTimestamp,
    });
  });

  it("parses typing frames", () => {
    const raw = messageEvent({
      v: 1,
      type: "typing.start",
      topic: `room:${wsRoomId}`,
      ts: wsTimestamp,
      data: { user_id: wsUserId, username: "luan" },
    });

    expect(parseFrame(raw)).toMatchObject({ type: "typing", action: "start" });
  });

  it("ignores a frame whose type the client does not know", () => {
    const raw = messageEvent({
      v: 1,
      type: "future.event",
      topic: "__presence__",
      ts: wsTimestamp,
      data: {},
    });
    expect(parseFrame(raw)).toBeNull();
  });

  it("ignores an unknown type with a nanosecond timestamp in the envelope", () => {
    const raw = messageEvent({
      v: 1,
      type: "future.event",
      topic: "__presence__",
      ts: "2026-11-05T15:04:05.123456789Z",
      data: {},
    });
    expect(parseFrame(raw)).toBeNull();
  });

  it("logs an unknown type once per type", () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => undefined);
    const frame = (type: string) =>
      messageEvent({ v: 1, type, topic: "__presence__", ts: wsTimestamp, data: {} });

    parseFrame(frame("once.only"));
    parseFrame(frame("once.only"));
    parseFrame(frame("other.type"));

    expect(debug).toHaveBeenCalledTimes(2);
    debug.mockRestore();
  });

  it("still rejects a known type with an invalid payload", () => {
    const raw = messageEvent({
      v: 1,
      type: "user.online",
      topic: "__presence__",
      ts: wsTimestamp,
      data: { user_id: 1 },
    });
    expect(() => parseFrame(raw)).toThrow("evento WebSocket incompatível");
  });

  it("never ignores a known type", () => {
    const room = `room:${wsRoomId}`;
    const user = { user_id: wsUserId, username: "luan" };
    const roomData = {
      id: wsRoomId,
      name: "geral",
      has_voice: false,
      staff_only: false,
      created_at: wsTimestamp,
    };
    const messageRef = { content_id: wsMessageId, room_id: wsRoomId, user_id: wsUserId };
    const dmTopic = `user:${wsUserId}`;
    const dmMessageRef = { content_id: wsMessageId, conversation_id: wsRoomId, user_id: wsUserId };
    const dmReaction = {
      conversation_id: wsRoomId,
      message_id: wsMessageId,
      emoji: "👍",
      ...user,
      count: 1,
    };
    const dmTyping = { conversation_id: wsRoomId, ...user };
    const samples: Record<string, { topic: string; data: unknown }> = {
      "room.created": { topic: room, data: roomData },
      "room.updated": { topic: room, data: roomData },
      "room.deleted": { topic: room, data: { id: wsRoomId, is_mod: false } },
      "message.created": {
        topic: room,
        data: {
          id: wsMessageId,
          room_id: wsRoomId,
          user_id: wsUserId,
          username: "luan",
          content: "oi",
          created_at: wsTimestamp,
          reply_to: null,
        },
      },
      "message.updated": { topic: room, data: { ...messageRef, content: "oi" } },
      "message.deleted": { topic: room, data: { ...messageRef, is_mod: false } },
      reaction_added: {
        topic: room,
        data: {
          message_id: wsMessageId,
          emoji: "🔥",
          user_id: wsUserId,
          username: "luan",
          count: 1,
        },
      },
      reaction_removed: {
        topic: room,
        data: {
          message_id: wsMessageId,
          emoji: "🔥",
          user_id: wsUserId,
          username: "luan",
          count: 0,
        },
      },
      "typing.start": { topic: room, data: user },
      "typing.stop": { topic: room, data: user },
      "dm.message.created": {
        topic: dmTopic,
        data: {
          id: wsMessageId,
          conversation_id: wsRoomId,
          ...user,
          display_name: "Luan",
          avatar_url: "",
          content: "oi",
          created_at: wsTimestamp,
          reply_to: null,
          reactions: [],
          attachments: [],
        },
      },
      "dm.message.updated": { topic: dmTopic, data: { ...dmMessageRef, content: "oi" } },
      "dm.message.deleted": { topic: dmTopic, data: dmMessageRef },
      "dm.reaction_added": { topic: dmTopic, data: dmReaction },
      "dm.reaction_removed": { topic: dmTopic, data: dmReaction },
      "dm.typing.start": { topic: dmTopic, data: dmTyping },
      "dm.typing.stop": { topic: dmTopic, data: dmTyping },
      "voice.presence.joined": { topic: room, data: [] },
      "voice.presence.left": { topic: room, data: [] },
      "voice.presence.snapshot": { topic: room, data: [] },
      "voice.away.snapshot": {
        topic: room,
        data: [{ user_id: wsUserId, username: "luan", since: wsTimestamp }],
      },
      "voice.away.ended": { topic: room, data: { user_id: wsUserId, reason: "returned" } },
      "voice.away.resync": { topic: "__presence__", data: {} },
      "voice.session.snapshot": { topic: room, data: { started_at: wsTimestamp } },
      "system.error": { topic: "x", data: { error: "e" } },
      "user.profile.updated": {
        topic: "__presence__",
        data: { ...user, display_name: "Luan", avatar_url: "", status_text: "" },
      },
      "user.online": { topic: "__presence__", data: user },
      "user.offline": { topic: "__presence__", data: user },
      "presence.snapshot": { topic: "__presence__", data: { online: 0, offline: 0, total: 0 } },
    };

    expect([...KNOWN_OUTBOUND_TYPES].sort()).toEqual(Object.keys(samples).sort());
    for (const [type, { topic, data }] of Object.entries(samples)) {
      const raw = messageEvent({ v: 1, type, topic, ts: wsTimestamp, data });
      expect(parseFrame(raw), type).not.toBeNull();
    }
  });

  it("rejects invalid json with an explicit protocol error", () => {
    const raw = { data: "nope" } as MessageEvent;
    expect(() => parseFrame(raw)).toThrow("evento WebSocket incompatível");
  });

  it("rejects the legacy flat protocol", () => {
    const raw = { data: '{"type":"message","id":"m1"}' } as MessageEvent;
    expect(() => parseFrame(raw)).toThrow("evento WebSocket incompatível");
  });

  it.each(["voice.presence.joined", "voice.presence.left", "voice.presence.snapshot"] as const)(
    "accepts %s frames",
    (type) => {
      const raw = messageEvent({
        v: 1,
        type,
        topic: `room:${wsRoomId}`,
        ts: wsTimestamp,
        data: [{ sid: "p1", user_id: wsUserId, username: "luan" }],
      });
      expect(parseFrame(raw)).toMatchObject({
        type,
        room_id: wsRoomId,
      });
    },
  );

  describe("away frames", () => {
    const frame = (type: string, topic: string, data: unknown) =>
      messageEvent({ v: 1, type, topic, ts: wsTimestamp, data });

    it("maps voice.away.snapshot, keeping the Go nanosecond since", () => {
      const since = "2026-08-13T00:00:00.123456789Z";
      const raw = frame("voice.away.snapshot", `room:${wsRoomId}`, [
        { user_id: wsUserId, username: "luan", since },
      ]);
      expect(parseFrame(raw)).toEqual({
        type: "voice.away.snapshot",
        room_id: wsRoomId,
        away: [{ userId: wsUserId, username: "luan", since }],
      });
    });

    it("accepts an empty voice.away.snapshot", () => {
      expect(parseFrame(frame("voice.away.snapshot", `room:${wsRoomId}`, []))).toEqual({
        type: "voice.away.snapshot",
        room_id: wsRoomId,
        away: [],
      });
    });

    it.each(["room_empty", "returned", "connection_closed"])(
      "maps voice.away.ended with reason %s",
      (reason) => {
        const raw = frame("voice.away.ended", `room:${wsRoomId}`, { user_id: wsUserId, reason });
        expect(parseFrame(raw)).toEqual({
          type: "voice.away.ended",
          room_id: wsRoomId,
          user_id: wsUserId,
          reason,
        });
      },
    );

    it("maps voice.away.resync", () => {
      expect(parseFrame(frame("voice.away.resync", "__presence__", {}))).toEqual({
        type: "voice.away.resync",
      });
    });

    it.each([
      [
        "a snapshot entry without since",
        "voice.away.snapshot",
        `room:${wsRoomId}`,
        [{ user_id: wsUserId, username: "luan" }],
      ],
      [
        "a snapshot with a non-uuid user",
        "voice.away.snapshot",
        `room:${wsRoomId}`,
        [{ user_id: "x", username: "l", since: wsTimestamp }],
      ],
      ["a snapshot that is not a list", "voice.away.snapshot", `room:${wsRoomId}`, {}],
      ["a snapshot on a bad topic", "voice.away.snapshot", "room:r1", []],
      [
        "an ended with an unknown reason",
        "voice.away.ended",
        `room:${wsRoomId}`,
        { user_id: wsUserId, reason: "x" },
      ],
      ["a resync on a room topic", "voice.away.resync", `room:${wsRoomId}`, {}],
    ])("raises the protocol error for %s", (_name, type, topic, data) => {
      expect(() => parseFrame(frame(type, topic, data))).toThrow("evento WebSocket incompatível");
    });
  });

  it("rejects a room topic without an UUID", () => {
    const raw = messageEvent({
      v: 1,
      type: "typing.start",
      topic: "room:r1",
      ts: wsTimestamp,
      data: { user_id: wsUserId, username: "luan" },
    });
    expect(() => parseFrame(raw)).toThrow("evento WebSocket incompatível");
  });

  it.each(["presence.snapshot", "user.online", "user.offline"] as const)(
    "accepts %s frame on __presence__ topic",
    (type) => {
      const data =
        type === "presence.snapshot"
          ? {
              online: 5,
              offline: 3,
              total: 8,
              online_users: [{ user_id: wsUserId, username: "luan" }],
            }
          : { user_id: wsUserId, username: "luan" };
      const raw = messageEvent({
        v: 1,
        type,
        topic: "__presence__",
        ts: wsTimestamp,
        data,
      });
      expect(parseFrame(raw)).toMatchObject({
        type,
        ...(type === "presence.snapshot"
          ? {
              online: 5,
              offline: 3,
              total: 8,
              online_users: [{ userId: wsUserId, username: "luan" }],
            }
          : { userId: wsUserId, username: "luan" }),
      });
    },
  );

  it("accepts presence.snapshot without online_users (omitempty no Go)", () => {
    const raw = messageEvent({
      v: 1,
      type: "presence.snapshot",
      topic: "__presence__",
      ts: wsTimestamp,
      data: { online: 0, offline: 6, total: 6 },
    });
    expect(parseFrame(raw)).toMatchObject({
      type: "presence.snapshot",
      online: 0,
      offline: 6,
      total: 6,
      online_users: [],
    });
  });

  it("rejects a frame larger than the limit", () => {
    const raw = {
      data: "x".repeat(MAX_FRAME_BYTES + 1),
    } as MessageEvent;
    expect(() => parseFrame(raw)).toThrow("frame WebSocket grande demais");
  });
});

describe("typing users", () => {
  const start = {
    type: "typing" as const,
    action: "start" as const,
    room_id: "r1",
    user_id: "u2",
    username: "Luan",
  };
  const stop = { ...start, action: "stop" as const };
  const typingIds = (users: TypingUsers) => Object.keys(users["r1"] ?? {});

  it("keeps a typing user for the resend interval plus the stop delay", () => {
    const users = updateTypingUsers({}, start, "u1", 1000);

    expect(typingIds(expireTypingUsers(users, 3999))).toEqual(["u2"]);
    expect(typingIds(expireTypingUsers(users, 4000))).toEqual([]);
  });

  it("refreshes a typing user on a new start", () => {
    const added = updateTypingUsers({}, start, "u1", 1000);
    const refreshed = updateTypingUsers(added, start, "u1", 2000);

    expect(typingIds(expireTypingUsers(refreshed, 4999))).toEqual(["u2"]);
    expect(typingIds(expireTypingUsers(refreshed, 5000))).toEqual([]);
  });

  it("waits 2 seconds before showing that someone stopped typing", () => {
    const typing = updateTypingUsers({}, start, "u1", 1000);
    const stopped = updateTypingUsers(typing, stop, "u1", 1500);

    expect(typingIds(expireTypingUsers(stopped, 3499))).toEqual(["u2"]);
    expect(typingIds(expireTypingUsers(stopped, 3500))).toEqual([]);
  });

  it("ignores a stop from someone who was not typing", () => {
    expect(updateTypingUsers({}, stop, "u1", 1000)).toEqual({});
  });

  it("ignores events from the current user", () => {
    expect(updateTypingUsers({}, { ...start, user_id: "u1" }, "u1", 1000)).toEqual({});
  });

  it("clears the typer as soon as their message arrives", () => {
    const users = updateTypingUsers({}, start, "u1", 1000);

    expect(typingIds(removeTypingUser(users, "r1", "u2"))).toEqual([]);
  });

  it("formats one or multiple names", () => {
    const luan = { userId: "u1", username: "Luan", expiresAt: 1000 };
    const bia = { userId: "u2", username: "Bia", expiresAt: 1000 };
    const ana = { userId: "u3", username: "Ana", expiresAt: 1000 };

    expect(typingIndicatorText([])).toBeNull();
    expect(typingIndicatorText([luan])).toBe("Luan está digitando");
    expect(typingIndicatorText([luan, bia])).toBe("Luan e Bia estão digitando");
    expect(typingIndicatorText([luan, bia, ana])).toBe("Várias pessoas estão digitando");
  });

  it("prefers the display name of whoever is typing", () => {
    const rafa = { userId: "u1", username: "rafa_92", expiresAt: 1000 };
    const carol = { userId: "u2", username: "carol", expiresAt: 1000 };
    const profiles = {
      u1: { userId: "u1", username: "rafa_92", displayName: "Rafa", avatarURL: "", statusText: "" },
      u2: { userId: "u2", username: "carol", displayName: "  ", avatarURL: "", statusText: "" },
    };

    expect(typingIndicatorText([rafa], profiles)).toBe("Rafa está digitando");
    expect(typingIndicatorText([rafa, carol], profiles)).toBe("Rafa e carol estão digitando");
  });
});

describe("voice presence", () => {
  const participant = {
    sid: "PA_1",
    user_id: "u1",
    username: "Luan",
  };
  const snapshot = {
    type: "voice.presence.snapshot" as const,
    room_id: "r1",
    participants: [participant],
  };

  it("stores the latest room snapshot", () => {
    expect(updateVoicePresence({}, snapshot)).toEqual({ r1: [participant] });
  });

  it("deduplicates participants by user id", () => {
    const duplicate = { ...participant, sid: "PA_2" };
    const presence = updateVoicePresence(
      {},
      {
        ...snapshot,
        participants: [participant, duplicate],
      },
    );

    expect(presence["r1"]).toEqual([duplicate]);
  });

  it.each(["voice.presence.joined", "voice.presence.left"] as const)(
    "replaces the snapshot on %s",
    (type) => {
      const previous = { r1: [participant], r2: [{ ...participant, user_id: "u2" }] };
      const next = updateVoicePresence(previous, {
        ...snapshot,
        type,
        participants: [{ ...participant, username: "Luan atualizado" }],
      });

      expect(next["r1"]?.[0]?.username).toBe("Luan atualizado");
      expect(next["r2"]).toBe(previous["r2"]);
    },
  );

  it("removes an empty room snapshot", () => {
    expect(updateVoicePresence({ r1: [participant] }, { ...snapshot, participants: [] })).toEqual(
      {},
    );
  });
});

describe("online users", () => {
  const luan = { userId: "u1", username: "Luan" };
  const bia = { userId: "u2", username: "Bia" };
  const onlineLuan = { ...luan, online: true };
  const onlineBia = { ...bia, online: true };

  it("adds a new online user", () => {
    expect(addOnlineUser({}, luan)).toEqual({ u1: onlineLuan });
  });

  it("does not duplicate an existing user", () => {
    const state = { u1: onlineLuan };
    expect(addOnlineUser(state, luan)).toBe(state);
  });

  it("adds multiple users", () => {
    const state = addOnlineUser(addOnlineUser({}, luan), bia);
    expect(state).toEqual({ u1: onlineLuan, u2: onlineBia });
  });

  it("keeps an existing user as offline", () => {
    const state = { u1: onlineLuan, u2: onlineBia };
    expect(removeOnlineUser(state, "u1")).toEqual({
      u1: { ...luan, online: false },
      u2: onlineBia,
    });
  });

  it("records an offline event for a user not present in the snapshot", () => {
    expect(removeOnlineUser({}, "u2", "Bia")).toEqual({ u2: { ...bia, online: false } });
  });

  it("updates presence without forgetting known members", () => {
    const state = replaceOnlineUsers({ u1: onlineLuan, u2: onlineBia }, [bia]);
    expect(state).toEqual({ u1: { ...luan, online: false }, u2: onlineBia });
  });

  it("returns an empty map for an empty snapshot", () => {
    expect(replaceOnlineUsers({}, [])).toEqual({});
  });

  it("keeps the last entry when the snapshot has duplicates", () => {
    const updated = { ...luan, username: "Luan atualizado" };
    expect(replaceOnlineUsers({}, [luan, updated])).toEqual({
      u1: { ...updated, online: true },
    });
  });
});

describe("isSessionRevokedClose", () => {
  it("ends the session only when the server revokes it", () => {
    expect(isSessionRevokedClose(4001)).toBe(true);
  });

  it("keeps the session on shutdown, network drops and the legacy empty close", () => {
    expect(isSessionRevokedClose(1001)).toBe(false);
    expect(isSessionRevokedClose(1005)).toBe(false);
    expect(isSessionRevokedClose(1006)).toBe(false);
    expect(isSessionRevokedClose(1013)).toBe(false);
  });
});

describe("createTypingAnnouncer", () => {
  const options = { startDelayMs: 1500, resendIntervalMs: 1000 };
  let sent: string[];
  const send = (roomId: string, action: "start" | "stop") => void sent.push(`${action}:${roomId}`);

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces once the person has been typing for the start delay", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(1499);
    announcer.typing("r1");
    expect(sent).toEqual([]);

    vi.advanceTimersByTime(1);
    announcer.typing("r1");
    expect(sent).toEqual(["start:r1"]);
  });

  it("stays silent when the person types once and stops", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(5000);

    expect(sent).toEqual([]);
  });

  it("stays silent for a message sent before the delay", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(1000);
    announcer.stop();

    expect(sent).toEqual([]);
  });

  it("stops an announced typing", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(1500);
    announcer.typing("r1");
    announcer.stop();

    expect(sent).toEqual(["start:r1", "stop:r1"]);
  });

  it("keeps an announced typing alive at most once per interval", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(1500);
    announcer.typing("r1");
    vi.advanceTimersByTime(999);
    announcer.typing("r1");
    vi.advanceTimersByTime(1);
    announcer.typing("r1");

    expect(sent).toEqual(["start:r1", "start:r1"]);
  });

  it("stops the previous room when typing moves to another room", () => {
    const announcer = createTypingAnnouncer({ send, ...options });

    announcer.typing("r1");
    vi.advanceTimersByTime(1500);
    announcer.typing("r1");
    announcer.typing("r2");
    vi.advanceTimersByTime(1500);
    announcer.typing("r2");

    expect(sent).toEqual(["start:r1", "stop:r1", "start:r2"]);
  });
});

describe("isNearBottom", () => {
  it("treats the last 80px as the bottom of the conversation", () => {
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 421 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 420 })).toBe(false);
  });
});

describe("anchoredScrollTop", () => {
  it("shifts scrollTop by the height added above", () => {
    expect(anchoredScrollTop({ scrollTop: 0, previousHeight: 1000, height: 1800 })).toBe(800);
  });

  it("keeps scrollTop when nothing was added", () => {
    expect(anchoredScrollTop({ scrollTop: 120, previousHeight: 1000, height: 1000 })).toBe(120);
  });
});

describe("isPrepend", () => {
  it("is true when only the first id changed", () => {
    expect(isPrepend({ firstId: "b", lastId: "z" }, { firstId: "a", lastId: "z" })).toBe(true);
  });

  it("is false when a new message arrived at the end", () => {
    expect(isPrepend({ firstId: "a", lastId: "y" }, { firstId: "a", lastId: "z" })).toBe(false);
  });

  it("is false on first render or an empty list", () => {
    expect(isPrepend(null, { firstId: "a", lastId: "z" })).toBe(false);
    expect(
      isPrepend({ firstId: "a", lastId: "z" }, { firstId: undefined, lastId: undefined }),
    ).toBe(false);
  });
});

describe("createFrameWatchdog", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("fires after the silence window", () => {
    const onTimeout = vi.fn();
    const watchdog = createFrameWatchdog({ timeoutMs: SOCKET_FRAME_WATCHDOG_MS, onTimeout });

    watchdog.touch();
    vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS - 1);
    expect(onTimeout).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("does not fire while frames keep arriving", () => {
    const onTimeout = vi.fn();
    const watchdog = createFrameWatchdog({ timeoutMs: SOCKET_FRAME_WATCHDOG_MS, onTimeout });

    for (let step = 0; step < 5; step += 1) {
      watchdog.touch();
      vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS - 1);
    }

    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("does not fire after stop", () => {
    const onTimeout = vi.fn();
    const watchdog = createFrameWatchdog({ timeoutMs: SOCKET_FRAME_WATCHDOG_MS, onTimeout });

    watchdog.touch();
    watchdog.stop();
    vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS * 2);

    expect(onTimeout).not.toHaveBeenCalled();
  });
});

describe("createPingScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sends on every interval and stops on stop", () => {
    const send = vi.fn();
    const scheduler = createPingScheduler({ intervalMs: SOCKET_PING_INTERVAL_MS, send });

    scheduler.start();
    vi.advanceTimersByTime(SOCKET_PING_INTERVAL_MS - 1);
    expect(send).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(SOCKET_PING_INTERVAL_MS);
    expect(send).toHaveBeenCalledTimes(2);

    scheduler.stop();
    vi.advanceTimersByTime(SOCKET_PING_INTERVAL_MS * 2);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("sendPingFrame", () => {
  it("sends a bare ping envelope only while the socket is open", () => {
    const send = vi.fn();
    const socket = { readyState: WebSocket.OPEN, send };

    sendPingFrame(socket);

    expect(send).toHaveBeenCalledWith(PING_FRAME);
    expect(PING_FRAME).toBe('{"type":"ping"}');
  });

  it("does nothing before the socket opens or after it closes", () => {
    const send = vi.fn();

    sendPingFrame({ readyState: WebSocket.CONNECTING, send });
    sendPingFrame({ readyState: WebSocket.CLOSING, send });
    sendPingFrame({ readyState: WebSocket.CLOSED, send });

    expect(send).not.toHaveBeenCalled();
  });
});

describe("isPongFrame", () => {
  it("recognizes the pong envelope", () => {
    expect(isPongFrame({ data: '{"type":"pong"}' } as MessageEvent)).toBe(true);
  });

  it("ignores frames that are not a pong", () => {
    expect(isPongFrame({ data: '{"type":"message"}' } as MessageEvent)).toBe(false);
    expect(isPongFrame({ data: "não é json" } as MessageEvent)).toBe(false);
    expect(isPongFrame({ data: new ArrayBuffer(0) } as MessageEvent)).toBe(false);
  });
});

describe("shouldShowReconnectingBanner", () => {
  it("stays hidden before the first connection", () => {
    expect(
      shouldShowReconnectingBanner({ hasConnected: false, online: true, socketOpen: false }),
    ).toBe(false);
  });

  it("stays hidden while the socket is open", () => {
    expect(
      shouldShowReconnectingBanner({ hasConnected: true, online: true, socketOpen: true }),
    ).toBe(false);
  });

  it("stays hidden while the browser is offline", () => {
    expect(
      shouldShowReconnectingBanner({ hasConnected: true, online: false, socketOpen: false }),
    ).toBe(false);
  });

  it("shows after a real drop once the socket has connected", () => {
    expect(
      shouldShowReconnectingBanner({ hasConnected: true, online: true, socketOpen: false }),
    ).toBe(true);
  });
});

describe("createSocketHeartbeat", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const heartbeatWith = () => {
    const sendPing = vi.fn();
    const onTimeout = vi.fn();
    const heartbeat = createSocketHeartbeat({
      timeoutMs: SOCKET_FRAME_WATCHDOG_MS,
      intervalMs: SOCKET_PING_INTERVAL_MS,
      sendPing,
      onTimeout,
    });

    return { heartbeat, sendPing, onTimeout };
  };

  it("leaves no timer behind when the socket closes before open", () => {
    const { heartbeat, sendPing, onTimeout } = heartbeatWith();

    heartbeat.close();

    expect(vi.getTimerCount()).toBe(0);

    vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS * 2);
    expect(sendPing).not.toHaveBeenCalled();
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("stops the ping and the watchdog when an open socket closes", () => {
    const { heartbeat, sendPing, onTimeout } = heartbeatWith();

    heartbeat.open();
    vi.advanceTimersByTime(SOCKET_PING_INTERVAL_MS);
    expect(sendPing).toHaveBeenCalledTimes(1);

    heartbeat.close();
    expect(vi.getTimerCount()).toBe(0);

    vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS * 2);
    expect(sendPing).toHaveBeenCalledTimes(1);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("keeps the watchdog alive while frames arrive", () => {
    const { heartbeat, onTimeout } = heartbeatWith();

    heartbeat.open();

    for (let step = 0; step < 5; step += 1) {
      heartbeat.frame();
      vi.advanceTimersByTime(SOCKET_FRAME_WATCHDOG_MS - 1);
    }

    expect(onTimeout).not.toHaveBeenCalled();
  });
});
