import { createRequire } from "node:module";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { CameraTileVideo } from "@/components/vozzera/CameraTileVideo";
import type { CameraState } from "@/lib/vozzera/camera-store";

type TestWindow = Window & typeof globalThis & { close: () => void };

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (html: string) => { window: TestWindow };
};
const dom = new JSDOM("<!doctype html><html><body></body></html>");
const globalNames = [
  "window",
  "document",
  "navigator",
  "Node",
  "Element",
  "HTMLElement",
  "HTMLMediaElement",
] as const;
const originalDescriptors = new Map(
  globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
);
const testWindow = dom.window as unknown as Record<(typeof globalNames)[number], unknown>;

beforeAll(() => {
  for (const name of globalNames) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value: testWindow[name],
    });
  }
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    value: true,
  });
});

afterAll(() => {
  for (const name of globalNames) {
    const descriptor = originalDescriptors.get(name);
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
      continue;
    }
    Reflect.deleteProperty(globalThis, name);
  }
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
  dom.window.close();
});

describe("CameraTileVideo", () => {
  it("attaches one video and detaches the same surface on unmount", async () => {
    const attach = vi.fn((element: HTMLMediaElement) => element);
    const detach = vi.fn(() => [] as HTMLMediaElement[]);
    const camera: CameraState = {
      on: true,
      muted: false,
      isLocal: false,
      facingMode: "user",
      track: { attach, detach },
    };
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(
        createElement(CameraTileVideo, {
          identity: "remote-1",
          name: "Luan",
          camera,
        }),
      );
    });

    const video = container.querySelector("video");
    expect(video).not.toBeNull();
    expect(attach).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledWith(video);

    await act(async () => root.unmount());

    expect(detach).toHaveBeenCalledTimes(1);
    expect(detach).toHaveBeenCalledWith(video);
  });
});
