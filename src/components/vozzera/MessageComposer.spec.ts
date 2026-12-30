// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessageComposer } from "@/components/vozzera/MessageComposer";
import { createDraftStore } from "@/lib/vozzera/message-display";
import type { ChatMessage } from "@/lib/vozzera/types";
import { prepareImage } from "@/lib/vozzera/uploads";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const attachment = {
  id: "image-1",
  content_type: "image/png",
  size_bytes: 10,
  url: "https://example.com/image",
  url_expires_at: "2030-01-01T00:00:00Z",
};
vi.mock("@/lib/vozzera/uploads", () => ({
  prepareImage: vi.fn(async () => new Blob(["image"], { type: "image/png" })),
  uploadImage: vi.fn(async () => attachment),
  removeUploadedImage: vi.fn(async () => {}),
  ImageUploadError: class extends Error {},
}));

function renderImageBatch() {
  const view = render(
    createElement(MessageComposer, {
      roomId: "room",
      roomName: "geral",
      drafts: createDraftStore(),
      disabled: false,
      onSend: vi.fn(),
      onTypingChange: vi.fn(),
    }),
  );
  const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, {
    target: {
      files: [
        new File(["first"], "first.png", { type: "image/png" }),
        new File(["second"], "second.png", { type: "image/png" }),
      ],
    },
  });
  return view;
}

describe("MessageComposer image confirmation", () => {
  it("keeps the image until the message is observed", async () => {
    const onSend = vi.fn();
    const drafts = createDraftStore();
    const props = {
      roomId: "room",
      roomName: "geral",
      drafts,
      disabled: false,
      onSend,
      onTypingChange: vi.fn(),
      messages: [] as ChatMessage[],
    };
    const view = render(createElement(MessageComposer, props));
    const input = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(["test"], "foto.png", { type: "image/png" })] },
    });
    const send = view.getByRole("button", { name: "Enviar" });
    await waitFor(() => expect(send.hasAttribute("disabled")).toBe(false));
    fireEvent.click(send);
    expect(onSend).toHaveBeenCalledWith("", ["image-1"]);
    expect(view.getByRole("button", { name: "Remover foto.png" }).hasAttribute("disabled")).toBe(
      true,
    );
    const message: ChatMessage = {
      id: "message",
      roomId: "room",
      userId: "user",
      username: "user",
      content: "",
      createdAt: "",
      updatedAt: "",
      replyTo: null,
      attachments: [attachment],
    };
    view.rerender(createElement(MessageComposer, { ...props, messages: [message] }));
    await waitFor(() =>
      expect(view.queryByRole("button", { name: "Remover foto.png" })).toBeNull(),
    );
  });
  it("does not allow sending while another selected image is still being prepared", async () => {
    let finishSecond!: (image: Blob) => void;
    vi.mocked(prepareImage)
      .mockImplementationOnce(async () => new Blob(["first"]))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishSecond = resolve;
          }),
      );
    const view = renderImageBatch();
    await waitFor(() => expect(prepareImage).toHaveBeenCalledTimes(2));
    expect(view.getByRole("button", { name: "Enviar" }).hasAttribute("disabled")).toBe(true);
    finishSecond(new Blob(["second"]));
    await waitFor(() =>
      expect(view.getByRole("button", { name: "Enviar" }).hasAttribute("disabled")).toBe(false),
    );
  });
  it("shows all selected images while the first is being prepared", async () => {
    let finishFirst!: (image: Blob) => void;
    vi.mocked(prepareImage).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    const view = renderImageBatch();
    expect(view.getByRole("button", { name: "Remover second.png" })).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: "Remover second.png" }));
    await waitFor(() => expect(prepareImage).toHaveBeenCalledTimes(1));
    finishFirst(new Blob(["first"]));
    await waitFor(() =>
      expect(view.getByRole("button", { name: "Enviar" }).hasAttribute("disabled")).toBe(false),
    );
    expect(prepareImage).toHaveBeenCalledTimes(1);
  });
  it("attaches an image pasted into the composer", async () => {
    const view = render(
      createElement(MessageComposer, {
        roomId: "room",
        roomName: "geral",
        drafts: createDraftStore(),
        disabled: false,
        onSend: vi.fn(),
        onTypingChange: vi.fn(),
      }),
    );
    const image = new File(["test"], "colada.png", { type: "image/png" });
    fireEvent.paste(view.getByRole("textbox"), {
      clipboardData: { files: [image], getData: () => "" },
    });
    await waitFor(() =>
      expect(view.getByRole("button", { name: "Remover colada.png" })).toBeTruthy(),
    );
  });
  it("does not block normal text paste", () => {
    const view = render(
      createElement(MessageComposer, {
        roomId: "room",
        roomName: "geral",
        drafts: createDraftStore(),
        disabled: false,
        onSend: vi.fn(),
        onTypingChange: vi.fn(),
      }),
    );
    const accepted = fireEvent.paste(view.getByRole("textbox"), {
      clipboardData: { files: [], items: [], getData: () => "texto" },
    });
    expect(accepted).toBe(true);
  });
  it("does not block text when clipboard also contains an image", async () => {
    const view = render(
      createElement(MessageComposer, {
        roomId: "room",
        roomName: "geral",
        drafts: createDraftStore(),
        disabled: false,
        onSend: vi.fn(),
        onTypingChange: vi.fn(),
      }),
    );
    const image = new File(["test"], "mista.png", { type: "image/png" });
    const accepted = fireEvent.paste(view.getByRole("textbox"), {
      clipboardData: { files: [image], getData: () => "legenda" },
    });
    expect(accepted).toBe(true);
    await waitFor(() =>
      expect(view.getByRole("button", { name: "Remover mista.png" })).toBeTruthy(),
    );
  });
});

describe("MessageComposer reply focus", () => {
  it("focuses the input when a reply is chosen", () => {
    const props = {
      roomId: "room",
      roomName: "geral",
      drafts: createDraftStore(),
      disabled: false,
      onSend: vi.fn(),
      onTypingChange: vi.fn(),
    };
    const replyingTo: ChatMessage = {
      id: "message",
      roomId: "room",
      userId: "user",
      username: "bia",
      content: "Oi",
      createdAt: "2026-01-01T12:00:00Z",
      updatedAt: "",
      replyTo: null,
    };
    const view = render(createElement(MessageComposer, props));
    const input = view.getByRole("textbox");
    input.blur();
    view.rerender(createElement(MessageComposer, { ...props, replyingTo }));
    expect(document.activeElement).toBe(input);
  });
});

describe("MessageComposer reply banner", () => {
  it("shows the quoted message without the markdown markers", () => {
    const replyingTo: ChatMessage = {
      id: "message",
      roomId: "room",
      userId: "user",
      username: "bia",
      content: "**resenha**",
      createdAt: "2026-01-01T12:00:00Z",
      updatedAt: "",
      replyTo: null,
    };
    const view = render(
      createElement(MessageComposer, {
        roomId: "room",
        roomName: "geral",
        drafts: createDraftStore(),
        disabled: false,
        onSend: vi.fn(),
        onTypingChange: vi.fn(),
        replyingTo,
      }),
    );

    expect(view.getByText("resenha")).toBeTruthy();
  });

  it("renders safe links inside the reply banner", () => {
    const replyingTo: ChatMessage = {
      id: "message",
      roomId: "room",
      userId: "user",
      username: "bia",
      content: "Veja [a doc](https://vozzera.app/docs)",
      createdAt: "2026-01-01T12:00:00Z",
      updatedAt: "",
      replyTo: null,
    };
    const view = render(
      createElement(MessageComposer, {
        roomId: "room",
        roomName: "geral",
        drafts: createDraftStore(),
        disabled: false,
        onSend: vi.fn(),
        onTypingChange: vi.fn(),
        replyingTo,
      }),
    );

    const link = view.getByRole("link", { name: "a doc" });
    expect(link.getAttribute("href")).toBe("https://vozzera.app/docs");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });
});
