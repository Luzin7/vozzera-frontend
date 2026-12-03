// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { MessageItem } from "@/components/vozzera/MessageItem";
import type { ChatAttachment, ChatMessage } from "@/lib/vozzera/types";

vi.mock("@/components/vozzera/ProfileCardTrigger", () => ({
  ProfileCardTrigger: ({ children }: { children: unknown }) => children,
}));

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

const makeAttachment = (id: string): ChatAttachment => ({
  id,
  content_type: "image/png",
  size_bytes: 1024,
  url: `https://cdn.exemplo.test/${id}.png`,
  url_expires_at: "2026-01-01T13:00:00Z",
});

const thumbnailImage = () => screen.getByRole("img", { name: "Imagem anexada" });
const firstThumbnail = () =>
  screen.getAllByRole("button", { name: "Ver imagem" })[0] as HTMLElement;
const viewer = () => screen.getByRole("dialog", { name: "Imagem anexada" });
const viewerImageSource = () => within(viewer()).getByRole("img").getAttribute("src");

const focusComposer = () => screen.getByLabelText("Mensagem").focus();

const renderMessageWithComposer = (message: ChatMessage = makeMessage()) =>
  render(
    createElement(
      "div",
      null,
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
          onReply: focusComposer,
          onEditContentChange: vi.fn(),
          onSaveEdit: vi.fn(),
          onCancelEdit: vi.fn(),
          onRoomClick: undefined,
        }),
      ),
      createElement("textarea", { "aria-label": "Mensagem" }),
    ),
  );

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  cleanup();
  await settleFocusTimers();
  vi.restoreAllMocks();
});

it("leaves focus on the composer after replying from the actions menu", async () => {
  renderMessageWithComposer();
  const trigger = screen.getByRole("button", { name: "Ações da mensagem" });

  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Responder" }));

  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(document.activeElement).toBe(screen.getByLabelText("Mensagem"));
});

it("returns focus to the actions button when the menu closes without a choice", async () => {
  renderMessageWithComposer();
  const trigger = screen.getByRole("button", { name: "Ações da mensagem" });

  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.keyDown(await screen.findByRole("menu"), { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(document.activeElement).toBe(trigger);
});

it("shows the display name without the handle at every width", () => {
  renderMessageWithComposer(makeMessage({ displayName: "Ana Souza" }));

  expect(screen.getByText("Ana Souza")).toBeTruthy();
  expect(screen.queryByText("@ana")).toBeNull();
});

it("shows the username alone when there is no display name", () => {
  renderMessageWithComposer();

  expect(screen.getByText("ana")).toBeTruthy();
  expect(screen.queryByText("@ana")).toBeNull();
});

it("renders the quoted preview without the markdown markers", () => {
  renderMessageWithComposer(
    makeMessage({ replyTo: { id: "message-0", username: "bia", content: "**resenha**" } }),
  );

  expect(screen.getByText("resenha")).toBeTruthy();
});

it("opens an attached image in the in-app viewer instead of a new tab", () => {
  const openWindow = vi.spyOn(window, "open");
  renderMessageWithComposer(makeMessage({ attachments: [makeAttachment("image-1")] }));
  const image = thumbnailImage();

  fireEvent.click(image);

  expect(image.closest("a")).toBeNull();
  expect(openWindow).not.toHaveBeenCalled();
  expect(viewerImageSource()).toBe("https://cdn.exemplo.test/image-1.png");
});

it("closes the image viewer on Escape and returns focus to the thumbnail", async () => {
  renderMessageWithComposer(makeMessage({ attachments: [makeAttachment("image-1")] }));
  const thumbnail = firstThumbnail();
  fireEvent.click(thumbnail);

  fireEvent.keyDown(viewer(), { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(thumbnail));
});

it("moves between the images of a message with the arrow keys", () => {
  renderMessageWithComposer(
    makeMessage({ attachments: [makeAttachment("image-1"), makeAttachment("image-2")] }),
  );
  fireEvent.click(firstThumbnail());

  fireEvent.keyDown(viewer(), { key: "ArrowRight" });

  expect(viewerImageSource()).toBe("https://cdn.exemplo.test/image-2.png");

  fireEvent.keyDown(viewer(), { key: "ArrowLeft" });

  expect(viewerImageSource()).toBe("https://cdn.exemplo.test/image-1.png");
});
