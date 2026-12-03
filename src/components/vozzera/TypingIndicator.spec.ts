// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { TypingIndicator } from "./TypingIndicator";

afterEach(cleanup);

it("keeps the slot when nobody is typing", () => {
  const view = render(createElement(TypingIndicator, { text: null }));

  expect(screen.getByRole("status").textContent).toBe("");
  expect(view.container.querySelectorAll("[data-typing-dot]")).toHaveLength(0);
});

it("shows who is typing next to three dots", () => {
  const view = render(createElement(TypingIndicator, { text: "Rafa está digitando" }));

  expect(screen.getByRole("status").textContent).toBe("Rafa está digitando");
  expect(view.container.querySelectorAll("[data-typing-dot]")).toHaveLength(3);
});

it("reserves the same height with and without text", () => {
  const view = render(createElement(TypingIndicator, { text: null }));
  const idleClassName = screen.getByRole("status").className;

  view.rerender(createElement(TypingIndicator, { text: "Rafa está digitando" }));

  expect(idleClassName).toContain("h-6");
  expect(screen.getByRole("status").className).toBe(idleClassName);
});

it("stops the dots for reduced motion", () => {
  const view = render(createElement(TypingIndicator, { text: "Rafa está digitando" }));

  const dots = Array.from(view.container.querySelectorAll("[data-typing-dot]"));

  expect(dots.every((dot) => dot.className.includes("motion-reduce:animate-none"))).toBe(true);
});
