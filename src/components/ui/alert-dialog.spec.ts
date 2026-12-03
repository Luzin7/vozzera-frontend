// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const alertDialog = (open: boolean) =>
  createElement(
    AlertDialog,
    { open },
    createElement(
      AlertDialogContent,
      null,
      createElement(AlertDialogTitle, null, "Title"),
      createElement(AlertDialogDescription, null, "Description"),
    ),
  );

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

const contentLayer = () => document.body.querySelector("[role='alertdialog']") as Element;

const bodyLayers = () =>
  Array.from(document.body.children)
    .filter((layer) => layer.hasAttribute("data-state"))
    .map(
      (layer) => `${layer.getAttribute("data-state")} ${layer.getAttribute("role") ?? "overlay"}`,
    );

const settleFocusTimers = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("AlertDialog layers", () => {
  beforeEach(animateLayersByState);

  afterEach(async () => {
    cleanup();
    await settleFocusTimers();
    vi.restoreAllMocks();
  });

  it("renders the overlay before the content", () => {
    render(alertDialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open alertdialog"]);
  });

  it("keeps the overlay before the content when reopened after only the overlay finished closing", () => {
    const view = render(alertDialog(true));
    view.rerender(alertDialog(false));
    finishExitAnimation(overlayLayer());

    expect(bodyLayers()).toEqual(["closed alertdialog"]);

    view.rerender(alertDialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open alertdialog"]);
  });

  it("keeps the overlay before the content when reopened after only the content finished closing", () => {
    const view = render(alertDialog(true));
    view.rerender(alertDialog(false));
    finishExitAnimation(contentLayer());

    expect(bodyLayers()).toEqual(["closed overlay"]);

    view.rerender(alertDialog(true));

    expect(bodyLayers()).toEqual(["open overlay", "open alertdialog"]);
  });

  it("removes both layers once their exit animations finish", () => {
    const view = render(alertDialog(true));
    view.rerender(alertDialog(false));
    finishExitAnimation(overlayLayer());
    finishExitAnimation(contentLayer());

    expect(bodyLayers()).toEqual([]);
  });

  it("renders no layer while closed", () => {
    render(alertDialog(false));

    expect(bodyLayers()).toEqual([]);
  });

  it("stops the closing overlay from intercepting clicks", () => {
    render(alertDialog(true));

    expect(overlayLayer().className.split(" ")).toContain(
      "data-[state=closed]:pointer-events-none!",
    );
  });

  it("skips the overlay fade under reduced motion", () => {
    render(alertDialog(true));

    expect(overlayLayer().className.split(" ")).toContain("motion-reduce:duration-0");
  });

  it("skips the content animation under reduced motion", () => {
    render(alertDialog(true));

    expect(contentLayer().className.split(" ")).toContain("motion-reduce:duration-0");
  });
});
