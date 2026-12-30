// @vitest-environment jsdom
import { createElement } from "react";
import type { ComponentProps } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessageList } from "@/components/vozzera/MessageList";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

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

afterEach(cleanup);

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
