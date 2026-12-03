import { describe, expect, it } from "vitest";

import { voiceChatPlacement } from "@/lib/vozzera/voice-chat-placement";

describe("voiceChatPlacement", () => {
  it("places the chat in the main column on mobile", () => {
    expect(
      voiceChatPlacement({
        isMobile: true,
        voiceChatOpen: true,
        hasVoiceRoom: true,
        stageHasNotice: false,
      }),
    ).toBe("main");
  });

  it("places the chat in the side column on desktop", () => {
    expect(
      voiceChatPlacement({
        isMobile: false,
        voiceChatOpen: true,
        hasVoiceRoom: true,
        stageHasNotice: false,
      }),
    ).toBe("aside");
  });

  it("has no placement while the chat is closed", () => {
    expect(
      voiceChatPlacement({
        isMobile: true,
        voiceChatOpen: false,
        hasVoiceRoom: true,
        stageHasNotice: false,
      }),
    ).toBeNull();
    expect(
      voiceChatPlacement({
        isMobile: false,
        voiceChatOpen: false,
        hasVoiceRoom: true,
        stageHasNotice: false,
      }),
    ).toBeNull();
  });

  it("gives the mobile main column to a stage notice", () => {
    expect(
      voiceChatPlacement({
        isMobile: true,
        voiceChatOpen: true,
        hasVoiceRoom: true,
        stageHasNotice: true,
      }),
    ).toBeNull();
  });

  it("keeps the side column next to a stage notice on desktop", () => {
    expect(
      voiceChatPlacement({
        isMobile: false,
        voiceChatOpen: true,
        hasVoiceRoom: true,
        stageHasNotice: true,
      }),
    ).toBe("aside");
  });

  it("has no placement without a visible voice room", () => {
    expect(
      voiceChatPlacement({
        isMobile: true,
        voiceChatOpen: true,
        hasVoiceRoom: false,
        stageHasNotice: false,
      }),
    ).toBeNull();
    expect(
      voiceChatPlacement({
        isMobile: false,
        voiceChatOpen: true,
        hasVoiceRoom: false,
        stageHasNotice: false,
      }),
    ).toBeNull();
  });
});
