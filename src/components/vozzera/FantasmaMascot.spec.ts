// @vitest-environment jsdom
import { createElement } from "react";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FANTASMA_VARIANTS, FantasmaMascot } from "@/components/vozzera/FantasmaMascot";

afterEach(cleanup);

describe("FantasmaMascot", () => {
  it("ships all 10 borderless SVG assets in public/mascot", () => {
    expect(FANTASMA_VARIANTS).toHaveLength(10);
    for (const variant of FANTASMA_VARIANTS) {
      expect(existsSync(resolve(process.cwd(), `public/mascot/fantasma-${variant}.svg`))).toBe(
        true,
      );
    }
  });

  it("renders square poses with fixed dimensions and decorative aria-hidden by default", () => {
    const { container } = render(createElement(FantasmaMascot, { variant: "oi", size: 64 }));
    const img = container.querySelector('img[data-fantasma="oi"]');
    expect(img?.getAttribute("src")).toBe("/mascot/fantasma-oi.svg");
    expect(img?.getAttribute("width")).toBe("64");
    expect(img?.getAttribute("height")).toBe("64");
    expect(img?.getAttribute("aria-hidden")).toBe("true");
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("renders compact marks with the 140:172 aspect ratio and optional dark tile", () => {
    const { container } = render(
      createElement(FantasmaMascot, {
        variant: "glifo",
        size: 20,
        tile: true,
        label: "Marca Vozzera",
      }),
    );
    const tile = container.querySelector("[data-fantasma-tile]");
    const img = container.querySelector('img[data-fantasma="glifo"]');
    expect(tile).not.toBeNull();
    expect(img?.getAttribute("width")).toBe("20");
    expect(img?.getAttribute("height")).toBe(String(Math.round((20 * 172) / 140)));
    expect(img?.getAttribute("alt")).toBe("Marca Vozzera");
    expect(img?.getAttribute("aria-hidden")).toBeNull();
  });
});
