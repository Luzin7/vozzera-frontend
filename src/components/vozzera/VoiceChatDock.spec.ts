// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { VoiceChatDock } from "@/components/vozzera/VoiceChatDock";
import { createDraftStore } from "@/lib/vozzera/message-display";
import type { ChatMessage } from "@/lib/vozzera/types";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

type DockProps = ComponentProps<typeof VoiceChatDock>;

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "message-1",
  roomId: "room-1",
  userId: "user-1",
  username: "ana",
  content: "Oi, pessoal",
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "",
  replyTo: null,
  ...overrides,
});

const makeProps = (overrides: Partial<DockProps> = {}): DockProps => ({
  roomId: "room-1",
  roomName: "Voz",
  drafts: createDraftStore(),
  messages: [makeMessage()],
  loading: false,
  typingText: null,
  canModerateMessages: false,
  disabled: false,
  onDelete: vi.fn(),
  onSend: vi.fn(),
  onTypingChange: vi.fn(),
  onClose: vi.fn(),
  historyFailed: false,
  onRetryHistory: vi.fn(),
  editLastRequest: 0,
  onEditLast: vi.fn(),
  ...overrides,
});

const renderDock = (props: DockProps) => render(createElement(VoiceChatDock, props));
const composer = () => screen.getByPlaceholderText("Conversar em #Voz");
const startReply = () =>
  fireEvent.click(screen.getByRole("button", { name: "Responder mensagem" }));
const typeAndSend = (content: string) => {
  fireEvent.change(composer(), { target: { value: content } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
};

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  cleanup();
  await settleFocusTimers();
});

describe("VoiceChatDock header", () => {
  it("titles the panel as the call chat", () => {
    renderDock(makeProps());
    expect(screen.getByRole("heading", { name: "Chat da chamada" })).toBeTruthy();
  });

  it("closes through a button named after the call chat", () => {
    const onClose = vi.fn();
    renderDock(makeProps({ onClose }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar chat da chamada" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("VoiceChatDock empty chat", () => {
  it("shows the waving mascot over the empty call chat", () => {
    const { container } = renderDock(makeProps({ messages: [] }));
    const mascots = container.querySelectorAll("img[data-fantasma]");
    expect(screen.getByText("Silêncio absoluto em #Voz")).toBeTruthy();
    expect(mascots).toHaveLength(1);
    expect(mascots[0]?.getAttribute("data-fantasma")).toBe("oi");
    expect(mascots[0]?.getAttribute("width")).toBe("48");
  });

  it("keeps the mascot out of a call chat with messages", () => {
    const { container } = renderDock(makeProps());
    expect(container.querySelectorAll("img[data-fantasma]")).toHaveLength(0);
  });
});

describe("VoiceChatDock reply", () => {
  it("offers the reply action on a message", () => {
    renderDock(makeProps());
    expect(screen.getByRole("button", { name: "Responder mensagem" })).toBeTruthy();
  });

  it("shows the reply banner with the quoted message", () => {
    renderDock(makeProps());
    startReply();
    const banner = screen.getByText("Respondendo a @ana").parentElement as HTMLElement;
    expect(within(banner).getByText("Oi, pessoal")).toBeTruthy();
  });

  it("cancels the reply with the banner button", () => {
    renderDock(makeProps());
    startReply();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar resposta" }));
    expect(screen.queryByText("Respondendo a @ana")).toBeNull();
  });

  it("cancels the reply with Escape in the composer", () => {
    renderDock(makeProps());
    startReply();
    fireEvent.keyDown(composer(), { key: "Escape" });
    expect(screen.queryByText("Respondendo a @ana")).toBeNull();
  });

  it("sends the message with the reply reference and clears the banner", () => {
    const props = makeProps();
    renderDock(props);
    startReply();
    typeAndSend("Olá");
    expect(props.onSend).toHaveBeenCalledWith("Olá", undefined, "message-1");
    expect(screen.queryByText("Respondendo a @ana")).toBeNull();
  });

  it("sends without a reference after the reply is cancelled", () => {
    const props = makeProps();
    renderDock(props);
    startReply();
    fireEvent.keyDown(composer(), { key: "Escape" });
    typeAndSend("Olá");
    expect(props.onSend).toHaveBeenCalledWith("Olá", undefined, undefined);
  });

  it("drops the reply when the original message is removed", () => {
    const props = makeProps();
    const view = renderDock(props);
    startReply();
    view.rerender(createElement(VoiceChatDock, { ...props, messages: [] }));
    expect(screen.queryByText("Respondendo a @ana")).toBeNull();
    typeAndSend("Olá");
    expect(props.onSend).toHaveBeenCalledWith("Olá", undefined, undefined);
  });

  it("drops the reply when the call room changes", () => {
    const props = makeProps();
    const view = renderDock(props);
    startReply();
    view.rerender(
      createElement(VoiceChatDock, {
        ...props,
        roomId: "room-2",
        messages: [makeMessage({ roomId: "room-2" })],
      }),
    );
    expect(screen.queryByText("Respondendo a @ana")).toBeNull();
  });

  it("shows the reply banner without the markdown markers", () => {
    renderDock(makeProps({ messages: [makeMessage({ content: "**resenha**" })] }));
    startReply();
    const banner = screen.getByText("Respondendo a @ana").parentElement as HTMLElement;
    expect(within(banner).getByText("resenha")).toBeTruthy();
  });

  it("renders the quoted preview without the markdown markers", () => {
    const reply = makeMessage({
      id: "message-2",
      username: "bia",
      content: "Tudo certo",
      replyTo: { id: "message-1", username: "ana", content: "**resenha**" },
    });
    const view = renderDock(makeProps({ messages: [reply] }));
    const item = view.container.querySelector('[data-message-id="message-2"]') as HTMLElement;
    expect(within(item).getByText("resenha")).toBeTruthy();
  });

  it("renders the quoted preview on a message that carries a reply", () => {
    const reply = makeMessage({
      id: "message-2",
      username: "bia",
      content: "Tudo certo",
      replyTo: { id: "message-1", username: "ana", content: "Oi, pessoal" },
    });
    const view = renderDock(makeProps({ messages: [makeMessage(), reply] }));
    const item = view.container.querySelector('[data-message-id="message-2"]') as HTMLElement;
    expect(within(item).getByText("@ana")).toBeTruthy();
    expect(within(item).getByText("Oi, pessoal")).toBeTruthy();
  });
});

describe("VoiceChatDock images", () => {
  it("opens an attached image in the in-app viewer", () => {
    const attachment = {
      id: "image-1",
      content_type: "image/png",
      size_bytes: 1024,
      url: "https://cdn.exemplo.test/image-1.png",
      url_expires_at: "2026-01-01T13:00:00Z",
    };
    renderDock(makeProps({ messages: [makeMessage({ attachments: [attachment] })] }));

    fireEvent.click(screen.getByRole("button", { name: "Ver imagem" }));

    const viewer = screen.getByRole("dialog", { name: "Imagem anexada" });
    expect(within(viewer).getByRole("img").getAttribute("src")).toBe(
      "https://cdn.exemplo.test/image-1.png",
    );
  });
});
