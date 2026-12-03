import { describe, expect, it } from "vitest";

import { fromEvent, type InboundEventType, type OutboundEvent } from "@/lib/vozzera/types";
import {
  KNOWN_OUTBOUND_TYPES,
  awayFrame,
  inboundFrame,
  outboundFrameSchema,
  voiceLeaveFrame,
} from "@/lib/vozzera/ws-schema";

describe("inboundFrame", () => {
  const roomId = "00000000-0000-4000-8000-000000000001";
  const roomCommands: InboundEventType[] = [
    "room.subscribe",
    "room.unsubscribe",
    "typing.start",
    "typing.stop",
  ];

  it.each(roomCommands)("builds a versioned %s command", (type) => {
    expect(inboundFrame(type, roomId)).toMatchObject({
      v: 1,
      type,
      topic: `room:${roomId}`,
      data: { room_id: roomId },
    });
  });

  it("builds voice.leave on the room topic with the room id and participant sid", () => {
    expect(voiceLeaveFrame({ roomId, sid: "PA_local" })).toEqual({
      v: 1,
      type: "voice.leave",
      topic: `room:${roomId}`,
      ts: expect.any(String),
      data: { room_id: roomId, sid: "PA_local" },
    });
  });

  it("puts message content inside data", () => {
    expect(inboundFrame("message", roomId, "oi").data).toEqual({
      room_id: roomId,
      content: "oi",
    });
  });

  it("carries the replied message id when present", () => {
    expect(
      inboundFrame("message", roomId, "oi", "00000000-0000-4000-8000-000000000002").data,
    ).toEqual({
      room_id: roomId,
      content: "oi",
      reply_to_message_id: "00000000-0000-4000-8000-000000000002",
    });
  });
});

describe("awayFrame", () => {
  const roomId = "00000000-0000-4000-8000-000000000001";

  it("builds voice.away.enter on the room topic without a user id", () => {
    expect(awayFrame({ type: "enter", intent: { roomId, reason: "idle" } })).toMatchObject({
      v: 1,
      type: "voice.away.enter",
      topic: `room:${roomId}`,
      data: { room_id: roomId, reason: "idle" },
    });
  });

  it("carries the connection reason", () => {
    expect(awayFrame({ type: "enter", intent: { roomId, reason: "connection" } }).data).toEqual({
      room_id: roomId,
      reason: "connection",
    });
  });

  it("builds voice.away.leave on the presence topic with empty data", () => {
    expect(awayFrame({ type: "leave" })).toMatchObject({
      v: 1,
      type: "voice.away.leave",
      topic: "__presence__",
      data: {},
    });
  });
});

describe("voice.session.snapshot frame", () => {
  const roomId = "00000000-0000-4000-8000-000000000001";
  const serverTs = "2026-11-05T12:00:00.000Z";
  const frame = (topic: string, data: unknown) => ({
    v: 1,
    type: "voice.session.snapshot",
    topic,
    ts: serverTs,
    data,
  });

  it("parses started_at as a string and maps the envelope ts to server_ts", () => {
    const startedAt = "2026-11-05T10:00:00.000Z";
    expect(outboundFrameSchema.parse(frame(`room:${roomId}`, { started_at: startedAt }))).toEqual({
      type: "voice.session.snapshot",
      room_id: roomId,
      started_at: startedAt,
      server_ts: serverTs,
    });
  });

  it("parses a null started_at", () => {
    expect(outboundFrameSchema.parse(frame(`room:${roomId}`, { started_at: null }))).toMatchObject({
      started_at: null,
    });
  });

  it("rejects a non-room topic", () => {
    expect(outboundFrameSchema.safeParse(frame("__presence__", { started_at: null })).success).toBe(
      false,
    );
  });

  it("is a known outbound type", () => {
    expect(KNOWN_OUTBOUND_TYPES.has("voice.session.snapshot")).toBe(true);
  });
});

describe("message.created frame without reply_to", () => {
  const roomId = "00000000-0000-4000-8000-000000000001";
  const serverTs = "2026-11-05T12:00:00.000Z";
  const frame = {
    v: 1,
    type: "message.created",
    topic: `room:${roomId}`,
    ts: serverTs,
    data: {
      id: "00000000-0000-4000-8000-000000000002",
      room_id: roomId,
      user_id: "00000000-0000-4000-8000-000000000003",
      username: "luan",
      content: "oi",
      created_at: serverTs,
    },
  };

  it("parses and yields replyTo null", () => {
    const event = outboundFrameSchema.parse(frame);
    expect(event).toMatchObject({ type: "message", action: "created", reply_to: null });
    expect(
      fromEvent(event as Extract<OutboundEvent, { type: "message"; action: "created" }>).replyTo,
    ).toBeNull();
  });
});

describe("user.profile.updated frame", () => {
  const userId = "00000000-0000-4000-8000-000000000003";
  const frame = (data: Record<string, unknown>) => ({
    v: 1,
    type: "user.profile.updated",
    topic: "__presence__",
    ts: "2026-11-05T12:00:00.000Z",
    data: {
      user_id: userId,
      username: "carol",
      display_name: "Carol Dias",
      avatar_url: "/api/avatars/carol?v=2",
      status_text: "desenhando",
      ...data,
    },
  });

  it("carries the bio when the server sends it", () => {
    expect(outboundFrameSchema.parse(frame({ bio: "Ilustradora." }))).toEqual({
      type: "user.profile.updated",
      userId,
      username: "carol",
      displayName: "Carol Dias",
      avatarURL: "/api/avatars/carol?v=2",
      statusText: "desenhando",
      bio: "Ilustradora.",
    });
  });

  it("carries an emptied bio", () => {
    expect(outboundFrameSchema.parse(frame({ bio: "" }))).toMatchObject({ bio: "" });
  });

  it("leaves the bio out when an older server does not send it", () => {
    expect(outboundFrameSchema.parse(frame({}))).toEqual({
      type: "user.profile.updated",
      userId,
      username: "carol",
      displayName: "Carol Dias",
      avatarURL: "/api/avatars/carol?v=2",
      statusText: "desenhando",
    });
  });
});
