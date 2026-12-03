import { describe, expect, it } from "vitest";

import { composerPlaceholder } from "./composer-placeholder";

describe("composerPlaceholder", () => {
  it("invites to talk in the room", () => {
    expect(composerPlaceholder({ roomName: "geral", disabled: false })).toBe("Conversar em #geral");
  });

  it("says the connection dropped while disabled", () => {
    expect(composerPlaceholder({ roomName: "geral", disabled: true })).toBe("Conexão perdida...");
  });
});
