// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { ChatMessage } from "@/lib/vozzera/types";
import { ReplyTargetProvider, useReplyTarget } from "@/lib/vozzera/use-reply-target";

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

const message = makeMessage();

function Dock({ roomId, messages }: Readonly<{ roomId: string; messages: ChatMessage[] }>) {
  const { replyingTo, startReply, cancelReply } = useReplyTarget(roomId, messages);

  return createElement(
    "div",
    null,
    createElement("button", { onClick: () => startReply(message) }, "Responder"),
    createElement("button", { onClick: cancelReply }, "Cancelar"),
    createElement("output", null, replyingTo?.id ?? "sem resposta"),
  );
}

const sharedDock = (key: string, roomId = "room-1", messages = [message]) =>
  createElement(ReplyTargetProvider, null, createElement(Dock, { key, roomId, messages }));

const localDock = (key: string) =>
  createElement("div", null, createElement(Dock, { key, roomId: "room-1", messages: [message] }));

const reply = () => fireEvent.click(screen.getByRole("button", { name: "Responder" }));
const pending = () => screen.getByRole("status").textContent;

afterEach(cleanup);

describe("useReplyTarget under ReplyTargetProvider", () => {
  it("keeps the pending reply when the consumer remounts", () => {
    const view = render(sharedDock("first"));
    reply();
    view.rerender(sharedDock("second"));
    expect(pending()).toBe("message-1");
  });

  it("cancels the pending reply", () => {
    render(sharedDock("first"));
    reply();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(pending()).toBe("sem resposta");
  });

  it("drops the pending reply when the consumer remounts in another room", () => {
    const view = render(sharedDock("first"));
    reply();
    view.rerender(sharedDock("second", "room-2", [makeMessage({ roomId: "room-2" })]));
    view.rerender(sharedDock("third"));
    expect(pending()).toBe("sem resposta");
  });

  it("drops the pending reply when the message is removed", () => {
    const view = render(sharedDock("first"));
    reply();
    view.rerender(sharedDock("first", "room-1", []));
    view.rerender(sharedDock("first"));
    expect(pending()).toBe("sem resposta");
  });
});

describe("useReplyTarget without a provider", () => {
  it("forgets the pending reply when the consumer remounts", () => {
    const view = render(localDock("first"));
    reply();
    expect(pending()).toBe("message-1");
    view.rerender(localDock("second"));
    expect(pending()).toBe("sem resposta");
  });
});
