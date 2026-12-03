// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessageImages } from "@/components/vozzera/MessageImages";
import { api } from "@/lib/vozzera/api";
import type { ChatAttachment } from "@/lib/vozzera/types";

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  api: vi.fn(),
}));

const THUMBNAIL_LABEL = "Ver imagem";
const IMAGE_ALT = "Imagem anexada";
const RENEWED_URL = "https://cdn.exemplo.test/image-1.png?assinatura=nova";

const makeAttachment = (id: string): ChatAttachment => ({
  id,
  content_type: "image/png",
  size_bytes: 1024,
  url: `https://cdn.exemplo.test/${id}.png`,
  url_expires_at: "2026-01-01T13:00:00Z",
});

const renderImages = (...ids: string[]) =>
  render(createElement(MessageImages, { attachments: ids.map(makeAttachment) }));

const renewWith = (url: string) =>
  vi.mocked(api).mockResolvedValue({ url, url_expires_at: "2026-01-01T14:00:00Z" });

const thumbnails = () => screen.getAllByRole("button", { name: THUMBNAIL_LABEL });
const thumbnailImage = () => screen.getByRole("img", { name: IMAGE_ALT });
const openViewer = (position = 0) => fireEvent.click(thumbnails()[position] as HTMLElement);
const viewer = () => screen.getByRole("dialog", { name: "Imagem anexada" });
const viewerImage = () => within(viewer()).getByRole("img", { name: IMAGE_ALT });
const viewerButton = (name: string) => within(viewer()).getByRole("button", { name });
const viewerBackdrop = () => viewer().querySelector('button[aria-hidden="true"]') as HTMLElement;
const shownViewerButtons = () =>
  within(viewer())
    .getAllByRole("button")
    .filter((button) => button.parentElement !== viewer());
const viewerButtonNames = () =>
  shownViewerButtons().map((button) => button.getAttribute("aria-label") ?? button.textContent);

function animateLayersByState() {
  const computeStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) =>
    Object.defineProperty(computeStyle(element, pseudo), "animationName", {
      configurable: true,
      get: () => (element.getAttribute("data-state") === "closed" ? "exit" : "enter"),
    }),
  );
}

function finishExitAnimation(layer: Element) {
  fireEvent(
    layer,
    Object.assign(new Event("animationend", { bubbles: true }), { animationName: "exit" }),
  );
}

const overlayLayer = () => document.body.querySelector("[data-state]:not([role])") as Element;

const bodyLayers = () =>
  Array.from(document.body.children)
    .filter((layer) => layer.hasAttribute("data-state"))
    .map(
      (layer) => `${layer.getAttribute("data-state")} ${layer.getAttribute("role") ?? "overlay"}`,
    );

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  cleanup();
  await settleFocusTimers();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("MessageImages thumbnails", () => {
  it("renews an expired thumbnail URL without asking the user", async () => {
    renewWith(RENEWED_URL);
    renderImages("image-1");

    fireEvent.error(thumbnailImage());

    await waitFor(() => expect(thumbnailImage().getAttribute("src")).toBe(RENEWED_URL));
  });

  it("shows an unavailable image as plain text, with no retry", async () => {
    vi.mocked(api).mockRejectedValue(new Error("attachment gone"));
    renderImages("image-1");

    fireEvent.error(thumbnailImage());

    expect(await screen.findByText("Imagem indisponível.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("MessageImages viewer", () => {
  it("opens on the clicked image", () => {
    renderImages("image-1", "image-2");

    openViewer(1);

    expect(viewerImage().getAttribute("src")).toBe("https://cdn.exemplo.test/image-2.png");
    expect(within(viewer()).getByText("2/2")).toBeTruthy();
  });

  it("closes on the close button", async () => {
    renderImages("image-1");
    openViewer();

    fireEvent.click(viewerButton("Fechar"));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes on a click outside the image", async () => {
    renderImages("image-1");
    openViewer();

    fireEvent.click(viewerBackdrop());

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("stays open on a click on the image", () => {
    renderImages("image-1");
    openViewer();

    fireEvent.click(viewerImage());

    expect(viewer()).toBeTruthy();
  });

  it("moves between images with the next and previous buttons", () => {
    renderImages("image-1", "image-2");
    openViewer();

    fireEvent.click(viewerButton("Próxima imagem"));

    expect(viewerImage().getAttribute("src")).toBe("https://cdn.exemplo.test/image-2.png");

    fireEvent.click(viewerButton("Imagem anterior"));

    expect(viewerImage().getAttribute("src")).toBe("https://cdn.exemplo.test/image-1.png");
  });

  it("offers only the direction that has an image", () => {
    renderImages("image-1", "image-2");
    openViewer();

    expect(viewerButtonNames()).toEqual(["Fechar", "Próxima imagem"]);
  });

  it("offers no navigation for a single image", () => {
    renderImages("image-1");
    openViewer();

    expect(viewerButtonNames()).toEqual(["Fechar"]);
    expect(within(viewer()).queryByText("1/1")).toBeNull();
  });

  it("shows a loading indicator until the image loads", () => {
    renderImages("image-1");
    openViewer();

    expect(within(viewer()).getByRole("status", { name: "Carregando…" })).toBeTruthy();

    fireEvent.load(viewerImage());

    expect(within(viewer()).queryByRole("status")).toBeNull();
  });

  it("links to the original image without opening it", () => {
    const openWindow = vi.spyOn(window, "open");
    renderImages("image-1");
    openViewer();

    const link = within(viewer()).getByRole("link", { name: "Abrir original" });

    expect(link.getAttribute("href")).toBe("https://cdn.exemplo.test/image-1.png");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("renews an expired URL and points the original link at the renewed one", async () => {
    renewWith(RENEWED_URL);
    renderImages("image-1");
    openViewer();

    fireEvent.error(viewerImage());

    await waitFor(() => expect(viewerImage().getAttribute("src")).toBe(RENEWED_URL));
    expect(
      within(viewer()).getByRole("link", { name: "Abrir original" }).getAttribute("href"),
    ).toBe(RENEWED_URL);
  });

  it("shows an unavailable image as plain text, with no retry or original link", async () => {
    vi.mocked(api).mockRejectedValue(new Error("attachment gone"));
    renderImages("image-1");
    openViewer();

    fireEvent.error(viewerImage());

    expect(await within(viewer()).findByText("Imagem indisponível.")).toBeTruthy();
    expect(viewerButtonNames()).toEqual(["Fechar"]);
    expect(within(viewer()).queryByRole("link")).toBeNull();
    expect(within(viewer()).queryByRole("status")).toBeNull();
  });

  it("skips the dialog transition under reduced motion", () => {
    renderImages("image-1");
    openViewer();

    expect(viewer().className).toContain("motion-reduce:duration-0");
  });

  it("keeps the overlay under the viewer when reopened during the exit animation", () => {
    animateLayersByState();
    renderImages("image-1");
    const thumbnail = thumbnails()[0] as HTMLElement;
    fireEvent.click(thumbnail);
    fireEvent.keyDown(viewer(), { key: "Escape" });
    finishExitAnimation(overlayLayer());

    expect(bodyLayers()).toEqual(["closed dialog"]);

    fireEvent.click(thumbnail);

    expect(bodyLayers()).toEqual(["open overlay", "open dialog"]);
  });
});
