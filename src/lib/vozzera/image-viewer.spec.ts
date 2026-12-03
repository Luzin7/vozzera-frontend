import { describe, expect, it } from "vitest";

import { stepImageIndex } from "@/lib/vozzera/image-viewer";

describe("stepImageIndex", () => {
  it("moves to the next image", () => {
    expect(stepImageIndex(0, 1, 3)).toBe(1);
  });

  it("moves to the previous image", () => {
    expect(stepImageIndex(2, -1, 3)).toBe(1);
  });

  it("stays on the last image", () => {
    expect(stepImageIndex(2, 1, 3)).toBe(2);
  });

  it("stays on the first image", () => {
    expect(stepImageIndex(0, -1, 3)).toBe(0);
  });
});
