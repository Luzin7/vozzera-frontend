// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Papo, type PapoExpression } from "@/components/vozzera/Papo";

const BODY = "var(--papo-body, var(--primary))";
const INK = "var(--papo-ink, var(--primary-foreground))";
const UPRIGHT_CURL = "M121 90C117 74 110 66 114 54C117 46 126 44 131 49";
const THINKING_CURL = "M121 90C119 70 133 58 148 62C157 65 160 74 155 81";
const SAD_CURL = "M121 90C120 79 111 72 101 75C93 78 89 85 91 93";
const WAVE_CLASS = "animate-pulse [animation-duration:1.6s] motion-reduce:animate-none";

afterEach(cleanup);

function renderPapo(props: Parameters<typeof Papo>[0] = {}) {
  const { container } = render(createElement(Papo, props));

  return container.querySelector("svg") as SVGSVGElement;
}

function curlOf(svg: SVGSVGElement) {
  return svg.querySelector("path")?.getAttribute("d");
}

function inkShapes(svg: SVGSVGElement) {
  return svg.querySelectorAll(`[fill="${INK}"], [stroke="${INK}"]`).length;
}

it("is decorative by default", () => {
  const svg = renderPapo();

  expect(svg.getAttribute("aria-hidden")).toBe("true");
  expect(svg.getAttribute("role")).toBeNull();
  expect(svg.getAttribute("focusable")).toBe("false");
  expect(screen.queryByRole("img")).toBeNull();
});

it("becomes a named image when it carries a label", () => {
  const svg = renderPapo({ label: "Papo ouvindo" });

  expect(screen.getByRole("img", { name: "Papo ouvindo" })).toBe(svg);
  expect(svg.getAttribute("aria-hidden")).toBeNull();
});

it("defaults to the neutral face at 32px", () => {
  const svg = renderPapo();

  expect(svg.getAttribute("data-papo")).toBe("neutral");
  expect(svg.getAttribute("width")).toBe("32");
  expect(svg.getAttribute("height")).toBe("32");
  expect(svg.getAttribute("viewBox")).toBe("38 32 178 178");
});

it("renders at the requested size", () => {
  const svg = renderPapo({ size: 96 });

  expect(svg.getAttribute("width")).toBe("96");
  expect(svg.getAttribute("height")).toBe("96");
});

it("keeps the caller's classes next to its own", () => {
  const svg = renderPapo({ className: "mx-auto" });

  expect(svg.getAttribute("class")).toBe("shrink-0 mx-auto");
});

it("paints the body and the curl from the brand token", () => {
  const svg = renderPapo();
  const [curl, body] = Array.from(svg.querySelectorAll("path"));

  expect(curl?.getAttribute("stroke")).toBe(BODY);
  expect(curl?.getAttribute("fill")).toBe("none");
  expect(body?.getAttribute("fill")).toBe(BODY);
});

it.each<[PapoExpression, string, number]>([
  ["neutral", UPRIGHT_CURL, 2],
  ["happy", UPRIGHT_CURL, 3],
  ["thinking", THINKING_CURL, 3],
  ["sad", SAD_CURL, 3],
  ["listening", UPRIGHT_CURL, 3],
])("draws the %s face", (expression, curl, inkCount) => {
  const svg = renderPapo({ expression });

  expect(svg.getAttribute("data-papo")).toBe(expression);
  expect(curlOf(svg)).toBe(curl);
  expect(inkShapes(svg)).toBe(inkCount);
});

it("lowers the eyelids only when sad", () => {
  const sad = renderPapo({ expression: "sad" });
  const neutral = renderPapo({ expression: "neutral" });

  expect(sad.querySelectorAll(`path[fill="${BODY}"]`)).toHaveLength(3);
  expect(neutral.querySelectorAll(`path[fill="${BODY}"]`)).toHaveLength(1);
});

it("pulses the sound waves while listening and stops for reduced motion", () => {
  const svg = renderPapo({ expression: "listening" });
  const near = svg.querySelector('[data-papo-wave="near"]');
  const far = svg.querySelector('[data-papo-wave="far"]');

  expect(near?.getAttribute("class")).toBe(WAVE_CLASS);
  expect(far?.getAttribute("class")).toBe(`${WAVE_CLASS} [animation-delay:400ms]`);
  expect(far?.getAttribute("opacity")).toBe(".55");
});

it.each<PapoExpression>(["neutral", "happy", "thinking", "sad"])(
  "has no sound waves or motion when %s",
  (expression) => {
    const svg = renderPapo({ expression });

    expect(svg.querySelector("[data-papo-wave]")).toBeNull();
    expect(svg.querySelector(".animate-pulse")).toBeNull();
  },
);
