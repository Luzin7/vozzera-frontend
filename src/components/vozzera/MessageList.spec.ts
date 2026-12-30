// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessageList } from "@/components/vozzera/MessageList";
import type { ChatMessage } from "@/lib/vozzera/types";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn() }),
}));

type ListProps = ComponentProps<typeof MessageList>;

const makeProps = (overrides: Partial<ListProps> = {}): ListProps => ({
  messages: [],
  loading: false,
  roomId: "room-1",
  roomName: "geral",
  typingText: null,
  canModerateMessages: false,
  onDelete: vi.fn(),
  onRoomClick: undefined,
  ...overrides,
});

const renderList = (props: ListProps) => render(createElement(MessageList, props));
const mascots = (container: HTMLElement) => container.querySelectorAll("img[data-fantasma]");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("MessageList empty room", () => {
  it("shows the mascot above the empty room line", () => {
    const { container } = renderList(makeProps());
    const mascot = mascots(container)[0];
    const line = screen.getByText("Silêncio absoluto em #geral");
    expect(mascots(container)).toHaveLength(1);
    expect(mascot?.getAttribute("data-fantasma")).toBe("oi");
    expect(mascot?.getAttribute("width")).toBe("48");
    expect(mascot?.nextElementSibling).toBe(line);
  });

  it("drops the mascot when the screen already has one", () => {
    const { container } = renderList(makeProps({ showEmptyMascot: false }));
    expect(screen.getByText("Silêncio absoluto em #geral")).toBeTruthy();
    expect(mascots(container)).toHaveLength(0);
  });

  it("shows the searching mascot in an empty search", () => {
    const { container } = renderList(makeProps({ searchQuery: "pizza" }));
    const mascot = mascots(container)[0];
    expect(screen.getByText("Nenhuma mensagem encontrada")).toBeTruthy();
    expect(mascots(container)).toHaveLength(1);
    expect(mascot?.getAttribute("data-fantasma")).toBe("procurando");
    expect(mascot?.getAttribute("width")).toBe("56");
  });

  it("keeps the mascot out of a failed history", () => {
    const { container } = renderList(makeProps({ historyFailed: true }));
    expect(screen.getByText("Não consegui carregar o histórico de #geral")).toBeTruthy();
    expect(mascots(container)).toHaveLength(0);
  });
});

const makeMessage = (overrides: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "m1",
  roomId: "room-1",
  userId: "user-1",
  username: "ana",
  content: "oi",
  createdAt: "2026-01-01T12:00:00Z",
  updatedAt: "",
  replyTo: null,
  ...overrides,
});

describe("MessageList jump to reply", () => {
  it("scrolls, focuses and highlights a loaded target message", () => {
    const scrollIntoView = vi.fn();
    const target = makeMessage({ id: "m1", content: "Original" });
    const reply = makeMessage({
      id: "m2",
      content: "Resposta",
      replyTo: { id: "m1", username: "ana", content: "Original" },
    });
    const { container } = renderList(makeProps({ messages: [target, reply] }));
    const targetEl = container.querySelector('[data-message-id="m1"]') as HTMLElement;
    targetEl.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole("button", { name: "Ir para mensagem de @ana" }));

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
    expect(document.activeElement).toBe(targetEl);
    expect(targetEl.className).toContain("bg-primary/10");
  });

  it("loads older pages until the quoted message appears", async () => {
    const scrollIntoView = vi.fn();
    const reply = makeMessage({
      id: "m3",
      content: "Resposta",
      replyTo: { id: "m1", username: "ana", content: "Antiga" },
    });
    const onLoadOlder = vi.fn();
    const view = renderList(
      makeProps({
        messages: [reply],
        olderHistory: { nextBefore: "cursor-1", loading: false, failed: false },
        onLoadOlder,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Ir para mensagem de @ana" }));
    expect(onLoadOlder).toHaveBeenCalledTimes(1);

    const target = makeMessage({ id: "m1", content: "Antiga" });
    view.rerender(
      createElement(
        MessageList,
        makeProps({
          messages: [target, reply],
          olderHistory: { nextBefore: null, loading: false, failed: false },
          onLoadOlder,
        }),
      ),
    );

    await waitFor(() => {
      const targetEl = view.container.querySelector('[data-message-id="m1"]') as HTMLElement;
      expect(document.activeElement).toBe(targetEl);
    });
    const targetEl = view.container.querySelector('[data-message-id="m1"]') as HTMLElement;
    expect(targetEl.className).toContain("bg-primary/10");
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it("shows a toast when the quoted message is missing after exhausting older history", () => {
    renderList(
      makeProps({
        messages: [
          makeMessage({
            id: "m2",
            content: "Resposta",
            replyTo: { id: "missing", username: "ana", content: "Sumiu" },
          }),
        ],
        olderHistory: { nextBefore: null, loading: false, failed: false },
        onLoadOlder: vi.fn(),
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Ir para mensagem de @ana" }));

    expect(toast).toHaveBeenCalledWith("Mensagem original não encontrada ou removida", {
      id: "reply-target-missing",
    });
  });

  it("stops loading older pages after 5 attempts and shows the missing toast", () => {
    const reply = makeMessage({
      id: "m99",
      content: "Resposta",
      replyTo: { id: "missing", username: "ana", content: "Muito antiga" },
    });
    const onLoadOlder = vi.fn();
    const view = renderList(
      makeProps({
        messages: [reply],
        olderHistory: { nextBefore: "cursor-1", loading: false, failed: false },
        onLoadOlder,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Ir para mensagem de @ana" }));

    for (let page = 2; page <= 6; page += 1) {
      view.rerender(
        createElement(
          MessageList,
          makeProps({
            messages: [reply],
            olderHistory: { nextBefore: `cursor-${page}`, loading: false, failed: false },
            onLoadOlder,
          }),
        ),
      );
    }

    expect(onLoadOlder).toHaveBeenCalledTimes(5);
    expect(toast).toHaveBeenCalledWith("Mensagem original não encontrada ou removida", {
      id: "reply-target-missing",
    });
  });

  it("stops and shows missing toast when loadOlder settles without advancing cursor", () => {
    const reply = makeMessage({
      id: "m99",
      content: "Resposta",
      replyTo: { id: "missing", username: "ana", content: "Sumiu" },
    });
    const onLoadOlder = vi.fn();
    const view = renderList(
      makeProps({
        messages: [reply],
        olderHistory: { nextBefore: "cursor-1", loading: false, failed: false },
        onLoadOlder,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Ir para mensagem de @ana" }));
    view.rerender(
      createElement(
        MessageList,
        makeProps({
          messages: [reply],
          olderHistory: { nextBefore: "cursor-1", loading: true, failed: false },
          onLoadOlder,
        }),
      ),
    );
    view.rerender(
      createElement(
        MessageList,
        makeProps({
          messages: [reply],
          olderHistory: { nextBefore: "cursor-1", loading: false, failed: false },
          onLoadOlder,
        }),
      ),
    );

    expect(onLoadOlder).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith("Mensagem original não encontrada ou removida", {
      id: "reply-target-missing",
    });
  });
});
