// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScreenShareStage } from "@/components/vozzera/ScreenShareStage";
import type { ScreenShare } from "@/lib/vozzera/use-screen-share";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ScreenShareStage", () => {
  it("keeps the live volume control inside the fullscreen container", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const track = { attach: vi.fn(), detach: vi.fn() } as unknown as ScreenShare["track"];
    const share = { id: "share", identity: "person", name: "Ana", track };
    const view = render(
      createElement(ScreenShareStage, {
        shares: [share],
        featuredId: share.id,
        featuredQuality: undefined,
        liveShares: [],
        watchingIdentities: new Set<string>(),
        onSelectShare: vi.fn(),
        onWatchShare: vi.fn(),
        onStopWatchingShare: vi.fn(),
        screenShareVolumes: { person: 0.5 },
        onSetScreenShareVolume: vi.fn(),
      }),
    );
    const fullscreen = view.getByRole("button", { name: "Ver em tela cheia" }).parentElement;
    fireEvent.click(view.getByRole("button", { name: "Volume da live" }));
    const slider = view.getByRole("slider", { name: "Volume da live" });
    expect(fullscreen?.contains(slider)).toBe(true);
    expect((slider as HTMLInputElement).value).toBe("0.5");
    fireEvent.keyDown(slider, { key: "Escape" });
    expect(view.queryByRole("slider", { name: "Volume da live" })).toBeNull();
  });
});
