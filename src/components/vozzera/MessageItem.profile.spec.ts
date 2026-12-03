// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MessageItem } from "@/components/vozzera/MessageItem";
import { useIsMobile } from "@/hooks/use-mobile";
import { API_BASE, getUserProfile } from "@/lib/vozzera/api";
import { parseFrame } from "@/lib/vozzera/chat";
import { updateMessageProfiles } from "@/lib/vozzera/live-profiles";
import type { ProfileUpdate } from "@/lib/vozzera/live-profiles";
import type { ChatMessage } from "@/lib/vozzera/types";

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  getUserProfile: vi.fn(),
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));

const ANA_ID = "00000000-0000-4000-8000-0000000000a1";

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "message-1",
  roomId: "room-1",
  userId: ANA_ID,
  username: "ana",
  displayName: "Ana Souza",
  content: "Oi",
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "",
  replyTo: null,
  ...overrides,
});

const receiveProfileFrame = (data: Record<string, string>) => {
  const event = parseFrame({
    data: JSON.stringify({
      v: 1,
      type: "user.profile.updated",
      topic: "__presence__",
      ts: "2026-11-05T12:00:00.000Z",
      data,
    }),
  } as MessageEvent);

  expect(event?.type).toBe("user.profile.updated");

  return event as ProfileUpdate;
};

const renderMessage = (message: ChatMessage = makeMessage()) =>
  render(
    createElement(
      "ul",
      null,
      createElement(MessageItem, {
        message,
        grouped: false,
        isLast: true,
        isOwnMessage: false,
        canDeleteMessage: false,
        isEditing: false,
        editContent: "",
        onStartEdit: vi.fn(),
        onRequestDelete: vi.fn(),
        onEditContentChange: vi.fn(),
        onSaveEdit: vi.fn(),
        onCancelEdit: vi.fn(),
        onRoomClick: undefined,
      }),
    ),
  );

const profileTriggers = () => screen.getAllByRole("button", { name: "Ver perfil de Ana Souza" });
const openCardHandle = async () => within(await screen.findByRole("dialog")).findByText("@ana");

beforeEach(() => {
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.mocked(getUserProfile).mockResolvedValue({
    id: ANA_ID,
    username: "ana",
    display_name: "Ana Souza",
    bio: "",
    status_text: "",
    avatar_url: "",
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("opens the profile card from the initials avatar", async () => {
  renderMessage();

  fireEvent.click(screen.getByText("AN"));

  expect(await openCardHandle()).toBeTruthy();
  expect(getUserProfile).toHaveBeenCalledWith(ANA_ID, expect.any(AbortSignal));
});

it("opens the profile card from the photo", async () => {
  const view = renderMessage(makeMessage({ avatarURL: "/api/avatars/ana?v=1" }));

  fireEvent.click(view.container.querySelector("img") as HTMLImageElement);

  expect(await openCardHandle()).toBeTruthy();
});

it("opens the profile card from the name", async () => {
  renderMessage();

  fireEvent.click(screen.getByText("Ana Souza"));

  expect(await openCardHandle()).toBeTruthy();
});

it("keeps one tab stop for the avatar and the name of the same person", () => {
  renderMessage();

  expect(profileTriggers().map((trigger) => trigger.tabIndex)).toEqual([-1, 0]);
});

it("shows the name and the avatar as clickable", () => {
  renderMessage();
  const [avatar, name] = profileTriggers();

  expect(avatar?.classList.contains("cursor-pointer")).toBe(true);
  expect(avatar?.classList.contains("hover:opacity-80")).toBe(true);
  expect(name?.classList.contains("cursor-pointer")).toBe(true);
  expect(name?.classList.contains("hover:underline")).toBe(true);
});

it("shows the name and avatar another client just saved on the messages already on screen", () => {
  const messages = updateMessageProfiles(
    { "room-1": [makeMessage()] },
    receiveProfileFrame({
      user_id: ANA_ID,
      username: "ana",
      display_name: "Ana S.",
      status_text: "",
      avatar_url: "/api/avatars/ana?v=2",
    }),
  );

  const view = renderMessage(messages["room-1"]?.[0]);

  expect(screen.getByText("Ana S.")).toBeTruthy();
  expect(screen.queryByText("Ana Souza")).toBeNull();
  expect(view.container.querySelector("img")?.getAttribute("src")).toBe(
    `${API_BASE}/api/avatars/ana?v=2`,
  );
});
