import { describe, expect, it } from "vitest";

import { shouldNotifyRoomMessage, updateVoicePresence } from "./chat";
import type { Room } from "./types";

const room: Room = {
  id: "voice",
  name: "Voz",
  created_by: null,
  has_voice: true,
  staff_only: false,
  created_at: "2026-01-01T00:00:00Z",
};

describe("notificações do chat", () => {
  it("notifica o chat da chamada apenas quem está nela", () => {
    const presence = { voice: [{ sid: "1", user_id: "ana", username: "Ana" }] };
    expect(shouldNotifyRoomMessage(room, presence, "ana")).toBe(true);
    expect(shouldNotifyRoomMessage(room, presence, "bia")).toBe(false);
    expect(shouldNotifyRoomMessage(room, presence, null)).toBe(false);
    expect(shouldNotifyRoomMessage(room, {}, "ana")).toBe(false);
  });

  it("mantém notificações de canais de texto e ignora salas desconhecidas", () => {
    expect(shouldNotifyRoomMessage({ ...room, has_voice: false }, {}, "ana")).toBe(true);
    expect(shouldNotifyRoomMessage(undefined, {}, "ana")).toBe(false);
  });
});

it("mantém o indicador quando a pessoa transmite em uma das sessões", () => {
  const result = updateVoicePresence(
    {},
    {
      type: "voice.presence.snapshot",
      room_id: "voice",
      participants: [
        { sid: "1", user_id: "ana", username: "Ana", streaming: true },
        { sid: "2", user_id: "ana", username: "Ana" },
      ],
    },
  );
  expect(result["voice"]?.[0]?.streaming).toBe(true);
});
