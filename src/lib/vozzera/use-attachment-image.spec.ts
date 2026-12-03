// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/vozzera/api";
import type { ChatAttachment } from "@/lib/vozzera/types";
import { useAttachmentImage } from "@/lib/vozzera/use-attachment-image";

vi.mock("@/lib/vozzera/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/vozzera/api")>()),
  api: vi.fn(),
}));

const EXPIRED_URL = "https://cdn.exemplo.test/image-1.png?assinatura=vencida";
const RENEWED_URL = "https://cdn.exemplo.test/image-1.png?assinatura=nova";

const makeAttachment = (overrides: Partial<ChatAttachment> = {}): ChatAttachment => ({
  id: "image-1",
  content_type: "image/png",
  size_bytes: 1024,
  url: EXPIRED_URL,
  url_expires_at: "2026-01-01T13:00:00Z",
  ...overrides,
});

const renewWith = (url: string) =>
  vi.mocked(api).mockResolvedValue({ url, url_expires_at: "2026-01-01T14:00:00Z" });

const renderImage = () => renderHook(() => useAttachmentImage(makeAttachment()));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("useAttachmentImage", () => {
  it("starts on the attachment URL, still loading", () => {
    const { result } = renderImage();

    expect(result.current).toMatchObject({ url: EXPIRED_URL, loaded: false, failed: false });
  });

  it("marks the image as loaded", () => {
    const { result } = renderImage();

    act(() => result.current.handleLoad());

    expect(result.current.loaded).toBe(true);
  });

  it("renews the URL on the first load error", async () => {
    renewWith(RENEWED_URL);
    const { result } = renderImage();

    act(() => result.current.handleError());

    await waitFor(() => expect(result.current).toMatchObject({ url: RENEWED_URL, version: 1 }));
    expect(api).toHaveBeenCalledWith("/api/attachments/image-1/url", {
      signal: expect.any(AbortSignal),
    });
    expect(result.current.failed).toBe(false);
  });

  it("fails when the renewed URL does not load either", async () => {
    renewWith(RENEWED_URL);
    const { result } = renderImage();
    act(() => result.current.handleError());
    await waitFor(() => expect(result.current.url).toBe(RENEWED_URL));

    act(() => result.current.handleError());

    expect(result.current.failed).toBe(true);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("fails when the URL cannot be renewed", async () => {
    vi.mocked(api).mockRejectedValue(new Error("attachment gone"));
    const { result } = renderImage();

    act(() => result.current.handleError());

    await waitFor(() => expect(result.current.failed).toBe(true));
  });
});
