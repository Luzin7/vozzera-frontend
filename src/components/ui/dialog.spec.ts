// @vitest-environment jsdom
import { createElement, Fragment, useState } from "react";
import { flushSync } from "react-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const dialog = (open: boolean) =>
  createElement(
    Dialog,
    { open },
    createElement(
      DialogContent,
      { "aria-describedby": undefined },
      createElement(DialogTitle, null, "Title"),
    ),
  );

function ReopenableDialog() {
  const [open, setOpen] = useState(true);
  return createElement(
    Fragment,
    null,
    createElement("button", { onClick: () => flushSync(() => setOpen(true)) }, "Reopen"),
    createElement(
      Dialog,
      { open, onOpenChange: setOpen },
      createElement(
        DialogContent,
        { "aria-describedby": undefined },
        createElement(DialogTitle, null, "Title"),
      ),
    ),
  );
}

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

const contentLayer = () => document.body.querySelector("[role='dialog']") as Element;

const bodyLayers = () =>
  Array.from(document.body.children)
    .filter((layer) => layer.hasAttribute("data-state"))
    .map(
      (layer) => `${layer.getAttribute("data-state")} ${layer.getAttribute("role") ?? "overlay"}`,
    );

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

function clickWithPointer(target: Element) {
  fireEvent.pointerDown(target, { button: 0 });
  fireEvent.click(target);
}

describe("Dialog layers", () => {
  beforeEach(animateLayersByState);

  afterEach(async () => {
    cleanup();
    await settleFocusTimers();
    vi.restoreAllMocks();
  });

  it("renders the overlay before the content", () => {
    render(dialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open dialog"]);
  });

  it("keeps the overlay before the content when reopened after only the overlay finished closing", () => {
    const view = render(dialog(true));
    view.rerender(dialog(false));
    finishExitAnimation(overlayLayer());

    expect(bodyLayers()).toEqual(["closed dialog"]);

    view.rerender(dialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open dialog"]);
  });

  it("keeps the overlay before the content when reopened after only the content finished closing", () => {
    const view = render(dialog(true));
    view.rerender(dialog(false));
    finishExitAnimation(contentLayer());

    expect(bodyLayers()).toEqual(["closed overlay"]);

    view.rerender(dialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open dialog"]);
  });

  it("removes both layers once their exit animations finish", () => {
    const view = render(dialog(true));
    view.rerender(dialog(false));
    finishExitAnimation(overlayLayer());
    finishExitAnimation(contentLayer());

    expect(bodyLayers()).toEqual([]);
  });

  it("renders no layer while closed", () => {
    render(dialog(false));

    expect(bodyLayers()).toEqual([]);
  });

  it("stops the closing overlay from intercepting clicks", () => {
    render(dialog(true));

    expect(overlayLayer().className.split(" ")).toContain(
      "data-[state=closed]:pointer-events-none!",
    );
  });

  it("skips the overlay fade under reduced motion", () => {
    render(dialog(true));

    expect(overlayLayer().className.split(" ")).toContain("motion-reduce:duration-0");
  });

  it("skips the content animation under reduced motion", () => {
    render(dialog(true));

    expect(contentLayer().className.split(" ")).toContain("motion-reduce:duration-0");
  });

  it("stays open when reopened by a click that started while closing", async () => {
    render(createElement(ReopenableDialog));
    await settleFocusTimers();
    fireEvent.keyDown(document, { key: "Escape" });

    expect(contentLayer().getAttribute("data-state")).toBe("closed");

    clickWithPointer(screen.getByText("Reopen"));

    expect(contentLayer().getAttribute("data-state")).toBe("open");
  });

  it("closes on a click on the overlay while open", async () => {
    render(createElement(ReopenableDialog));
    await settleFocusTimers();

    clickWithPointer(overlayLayer());

    expect(contentLayer().getAttribute("data-state")).toBe("closed");
  });
});
