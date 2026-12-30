import { describe, expect, it } from "vitest";

import { fromEvent, fromHistory } from "./types";
import type { HistoryMessage, ReplyPreview } from "./types";

const reply: ReplyPreview = {
  id: "m0",
  username: "bia",
  content: "mensagem original",
};

describe("fromHistory", () => {
  const history: HistoryMessage = {
    id: "m1",
    content: "oi",
    created_at: "2026-08-13T00:00:00Z",
    user_id: "u1",
    username: "luan",
  };

  it("maps snake_case into camelCase and injects roomId", () => {
    expect(fromHistory(history, "r1")).toEqual({
      id: "m1",
      roomId: "r1",
      userId: "u1",
      username: "luan",
      displayName: "",
      avatarURL: "",
      content: "oi",
      createdAt: "2026-08-13T00:00:00Z",
      updatedAt: "",
      replyTo: null,
      attachments: [],
      reactions: [],
    });
  });

  it("maps reactions from history", () => {
    const reactions = [{ emoji: "👍", count: 2, user_ids: ["u1", "u2"] }];
    expect(fromHistory({ ...history, reactions }, "r1").reactions).toEqual(reactions);
  });

  it("maps image attachments", () => {
    const attachments = [
      {
        id: "a1",
        content_type: "image/png",
        size_bytes: 42,
        url: "https://example.com/i",
        url_expires_at: "2026-12-02T00:00:00Z",
      },
    ];
    expect(fromHistory({ ...history, attachments }, "r1").attachments).toEqual(attachments);
  });

  it("maps profile fields from history", () => {
    const result = fromHistory(
      { ...history, display_name: "Luan", avatar_url: "/avatar?v=1" },
      "r1",
    );
    expect(result.displayName).toBe("Luan");
    expect(result.avatarURL).toBe("/avatar?v=1");
  });

  it("maps reply_to into replyTo", () => {
    expect(fromHistory({ ...history, reply_to: reply }, "r1").replyTo).toEqual(reply);
  });
});

describe("fromEvent", () => {
  const base = {
    type: "message" as const,
    action: "created" as const,
    id: "m1",
    room_id: "r1",
    user_id: "u1",
    username: "luan",
    content: "oi",
    created_at: "2026-08-13T00:00:00Z",
  };

  it("maps the envelope into a ChatMessage", () => {
    expect(fromEvent(base)).toEqual({
      id: "m1",
      roomId: "r1",
      userId: "u1",
      username: "luan",
      displayName: "",
      avatarURL: "",
      content: "oi",
      createdAt: "2026-08-13T00:00:00Z",
      updatedAt: "",
      replyTo: null,
      attachments: [],
      reactions: [],
    });
  });

  it("maps reactions from a message event", () => {
    const reactions = [{ emoji: "🎉", count: 1, user_ids: ["u1"] }];
    expect(fromEvent({ ...base, reactions }).reactions).toEqual(reactions);
  });

  it("maps profile fields from a message event", () => {
    const result = fromEvent({ ...base, display_name: "Luan", avatar_url: "/avatar?v=1" });
    expect(result.displayName).toBe("Luan");
    expect(result.avatarURL).toBe("/avatar?v=1");
  });

  it("maps reply_to into replyTo", () => {
    expect(fromEvent({ ...base, reply_to: reply }).replyTo).toEqual(reply);
  });
});
