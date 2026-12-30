import { describe, expect, it } from "vitest";

import {
  applyReactionAdded,
  applyReactionRemoved,
  hasReacted,
  replaceReactionSummary,
  restoreReactionEntry,
  shouldAddReaction,
  updateMessageReactions,
} from "@/lib/vozzera/reactions";
import type { ChatMessage } from "@/lib/vozzera/types";

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "m1",
  roomId: "r1",
  userId: "u1",
  username: "ana",
  content: "oi",
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "",
  replyTo: null,
  reactions: [],
  ...overrides,
});

describe("hasReacted", () => {
  it("returns true when the current user is in user_ids", () => {
    expect(hasReacted({ emoji: "👍", count: 1, user_ids: ["u1"] }, "u1")).toBe(true);
    expect(hasReacted({ emoji: "👍", count: 1, user_ids: ["u2"] }, "u1")).toBe(false);
    expect(hasReacted({ emoji: "👍", count: 1, user_ids: ["u1"] }, null)).toBe(false);
  });
});

describe("shouldAddReaction", () => {
  it("adds when the emoji is absent or the user has not reacted", () => {
    expect(shouldAddReaction(undefined, "👍", "u1")).toBe(true);
    expect(shouldAddReaction([{ emoji: "👍", count: 1, user_ids: ["u2"] }], "👍", "u1")).toBe(true);
  });

  it("removes when the user already reacted with the emoji", () => {
    expect(shouldAddReaction([{ emoji: "👍", count: 1, user_ids: ["u1"] }], "👍", "u1")).toBe(
      false,
    );
  });
});

describe("applyReactionAdded", () => {
  it("creates a new reaction entry when absent", () => {
    expect(applyReactionAdded([], { emoji: "🔥", userId: "u1" })).toEqual([
      { emoji: "🔥", count: 1, user_ids: ["u1"] },
    ]);
  });

  it("increments count and appends user id idempotently", () => {
    const initial = [{ emoji: "🔥", count: 1, user_ids: ["u1"] }];
    expect(applyReactionAdded(initial, { emoji: "🔥", userId: "u1", count: 1 })).toEqual([
      { emoji: "🔥", count: 1, user_ids: ["u1"] },
    ]);
    expect(applyReactionAdded(initial, { emoji: "🔥", userId: "u2", count: 2 })).toEqual([
      { emoji: "🔥", count: 2, user_ids: ["u1", "u2"] },
    ]);
  });
});

describe("applyReactionRemoved", () => {
  it("removes the entry when count reaches zero", () => {
    expect(
      applyReactionRemoved([{ emoji: "🔥", count: 1, user_ids: ["u1"] }], {
        emoji: "🔥",
        userId: "u1",
        count: 0,
      }),
    ).toEqual([]);
  });

  it("keeps the entry and removes only the matching user id", () => {
    expect(
      applyReactionRemoved([{ emoji: "🔥", count: 2, user_ids: ["u1", "u2"] }], {
        emoji: "🔥",
        userId: "u1",
        count: 1,
      }),
    ).toEqual([{ emoji: "🔥", count: 1, user_ids: ["u2"] }]);
  });
});

describe("replaceReactionSummary", () => {
  it("replaces an existing emoji in place and deletes zero counts", () => {
    const initial = [
      { emoji: "👍", count: 1, user_ids: ["u1"] },
      { emoji: "🔥", count: 1, user_ids: ["u1"] },
    ];
    expect(
      replaceReactionSummary(initial, { emoji: "👍", count: 2, user_ids: ["u1", "u2"] }),
    ).toEqual([
      { emoji: "👍", count: 2, user_ids: ["u1", "u2"] },
      { emoji: "🔥", count: 1, user_ids: ["u1"] },
    ]);
    expect(replaceReactionSummary(initial, { emoji: "👍", count: 0, user_ids: [] })).toEqual([
      { emoji: "🔥", count: 1, user_ids: ["u1"] },
    ]);
  });
});

describe("restoreReactionEntry", () => {
  it("restores the exact snapshot including server count above user_ids length", () => {
    const snapshot = { emoji: "🔥", count: 5, user_ids: ["u1"] };
    expect(restoreReactionEntry([{ emoji: "🔥", count: 4, user_ids: [] }], "🔥", snapshot)).toEqual(
      [snapshot],
    );
    expect(
      restoreReactionEntry([{ emoji: "🔥", count: 1, user_ids: ["u1"] }], "🔥", undefined),
    ).toEqual([]);
  });
});

describe("updateMessageReactions", () => {
  it("updates only the matching message in the room", () => {
    const messages = { r1: [makeMessage({ id: "m1" }), makeMessage({ id: "m2" })] };
    const updated = updateMessageReactions(messages, "r1", "m2", (reactions) =>
      applyReactionAdded(reactions, { emoji: "🎉", userId: "u1" }),
    );
    expect(updated["r1"]?.[0]?.reactions).toEqual([]);
    expect(updated["r1"]?.[1]?.reactions).toEqual([{ emoji: "🎉", count: 1, user_ids: ["u1"] }]);
  });

  it("returns the same reference when room or message is missing", () => {
    const messages = { r1: [makeMessage({ id: "m1" })] };
    expect(updateMessageReactions(messages, "r2", "m1", (r) => r)).toBe(messages);
    expect(updateMessageReactions(messages, "r1", "m9", (r) => r)).toBe(messages);
  });
});
