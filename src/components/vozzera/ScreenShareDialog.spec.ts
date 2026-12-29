// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ScreenShareDialog } from "@/components/vozzera/ScreenShareDialog";
import { SCREEN_SHARE_ECHO_DIALOG_WARNING } from "@/lib/vozzera/screen-share-audio";

function stubSupportedConstraints(restrictOwnAudio?: boolean) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getSupportedConstraints: () => ({ restrictOwnAudio }),
    },
  });
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("ScreenShareDialog echo warning", () => {
  it("shows the echo warning when restrictOwnAudio is not supported", () => {
    stubSupportedConstraints(false);
    render(
      createElement(ScreenShareDialog, {
        open: true,
        onOpenChange: vi.fn(),
        onStart: vi.fn(),
      }),
    );

    expect(screen.getByRole("status").textContent).toContain(SCREEN_SHARE_ECHO_DIALOG_WARNING);
    expect(screen.queryByText(/prefira uma janela/i)).toBeNull();
  });

  it("hides the echo warning when restrictOwnAudio is supported", () => {
    stubSupportedConstraints(true);
    render(
      createElement(ScreenShareDialog, {
        open: true,
        onOpenChange: vi.fn(),
        onStart: vi.fn(),
      }),
    );

    expect(screen.queryByText(SCREEN_SHARE_ECHO_DIALOG_WARNING)).toBeNull();
    expect(screen.getByText(/prefira uma janela/i)).toBeTruthy();
  });
});
