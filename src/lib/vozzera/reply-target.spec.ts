import { describe, expect, it } from "vitest";

import { liveReplyTarget, shouldCancelReplyOnKey } from "@/lib/vozzera/reply-target";
import type { ChatMessage } from "@/lib/vozzera/types";

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "message-1",
  roomId: "room-1",
  userId: "user-1",
  username: "ana",
  content: "Oi",
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "",
  replyTo: null,
  ...overrides,
});

describe("liveReplyTarget", () => {
  it("returns null without a target", () => {
    expect(liveReplyTarget(null, "room-1", [makeMessage()])).toBeNull();
  });

  it("returns the message while it is still in the room", () => {
    const message = makeMessage();
    expect(liveReplyTarget(message, "room-1", [message])).toBe(message);
  });

  it("returns the current version of an edited message", () => {
    const edited = makeMessage({ content: "Oi, editado" });
    expect(liveReplyTarget(makeMessage(), "room-1", [edited])).toBe(edited);
  });

  it("returns null when the room changed", () => {
    const message = makeMessage();
    expect(liveReplyTarget(message, "room-2", [message])).toBeNull();
  });

  it("returns null without a room", () => {
    const message = makeMessage();
    expect(liveReplyTarget(message, null, [message])).toBeNull();
  });

  it("returns null when the message left the list", () => {
    expect(liveReplyTarget(makeMessage(), "room-1", [makeMessage({ id: "message-2" })])).toBeNull();
  });
});

describe("shouldCancelReplyOnKey", () => {
  it("cancels on Escape while replying", () => {
    expect(shouldCancelReplyOnKey({ key: "Escape", isComposing: false, replying: true })).toBe(
      true,
    );
  });

  it("ignores Escape without a reply", () => {
    expect(shouldCancelReplyOnKey({ key: "Escape", isComposing: false, replying: false })).toBe(
      false,
    );
  });

  it("ignores Escape while composing", () => {
    expect(shouldCancelReplyOnKey({ key: "Escape", isComposing: true, replying: true })).toBe(
      false,
    );
  });

  it("ignores other keys", () => {
    expect(shouldCancelReplyOnKey({ key: "Enter", isComposing: false, replying: true })).toBe(
      false,
    );
  });
});
