import { describe, expect, it } from "vitest";

import {
  applyDMMessageToConversations,
  dmKeyFor,
  dmMessageFromEvent,
  sortDMs,
  updateDMPeerProfile,
} from "@/lib/vozzera/dm";
import type { DMConversation, OutboundEvent } from "@/lib/vozzera/types";

const DM_1 = "00000000-0000-4000-8000-000000000101";
const DM_2 = "00000000-0000-4000-8000-000000000102";
const CAROL = "00000000-0000-4000-8000-0000000000c1";
const LUAN = "00000000-0000-4000-8000-0000000000d1";

const makeDM = (overrides: Partial<DMConversation> = {}): DMConversation => ({
  id: DM_1,
  peer: { user_id: CAROL, username: "carol", display_name: "Carol", avatar_url: "" },
  last_message: null,
  last_message_at: null,
  created_at: "2026-12-01T10:00:00Z",
  ...overrides,
});

const makeCreatedEvent = (
  overrides: Partial<Extract<OutboundEvent, { type: "dm.message.created" }>> = {},
): Extract<OutboundEvent, { type: "dm.message.created" }> => ({
  type: "dm.message.created",
  id: "00000000-0000-4000-8000-000000000901",
  conversation_id: DM_1,
  user_id: CAROL,
  username: "carol",
  display_name: "Carol",
  avatar_url: "/api/users/carol/avatar?v=1",
  content: "oi",
  created_at: "2026-12-01T12:00:00Z",
  reply_to: null,
  reactions: [],
  attachments: [],
  ...overrides,
});

describe("dm helpers", () => {
  it("sorts conversations by most recent activity", () => {
    const older = makeDM({ id: DM_1, last_message_at: "2026-12-01T10:00:00Z" });
    const newer = makeDM({ id: DM_2, last_message_at: "2026-12-01T11:00:00Z" });

    expect(sortDMs([older, newer]).map((item) => item.id)).toEqual([DM_2, DM_1]);
  });

  it("maps a dm.message.created event into a dm:-keyed ChatMessage", () => {
    const msg = dmMessageFromEvent(makeCreatedEvent());
    expect(msg.roomId).toBe(dmKeyFor(DM_1));
    expect(msg.displayName).toBe("Carol");
    expect(msg.content).toBe("oi");
  });

  it("upserts an incoming conversation from a peer and updates existing rows", () => {
    const created = applyDMMessageToConversations([], makeCreatedEvent(), LUAN);
    expect(created).toHaveLength(1);
    expect(created[0]?.peer.user_id).toBe(CAROL);
    expect(created[0]?.last_message?.content).toBe("oi");

    const updated = applyDMMessageToConversations(
      created,
      makeCreatedEvent({ content: "tudo bem?", created_at: "2026-12-01T12:05:00Z" }),
      LUAN,
    );
    expect(updated).toHaveLength(1);
    expect(updated[0]?.last_message?.content).toBe("tudo bem?");
    expect(updated[0]?.last_message_at).toBe("2026-12-01T12:05:00Z");
  });

  it("updates peer profile metadata on profile update", () => {
    const next = updateDMPeerProfile([makeDM()], {
      userId: CAROL,
      username: "carol",
      displayName: "Carol Dias",
      avatarURL: "/api/users/carol/avatar?v=2",
    });

    expect(next[0]?.peer.display_name).toBe("Carol Dias");
    expect(next[0]?.peer.avatar_url).toBe("/api/users/carol/avatar?v=2");
  });
});
