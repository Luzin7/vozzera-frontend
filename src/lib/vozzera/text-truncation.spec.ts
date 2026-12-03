import { describe, expect, it } from "vitest";

import { isTextTruncated } from "@/lib/vozzera/text-truncation";

describe("isTextTruncated", () => {
  it("is true when the text is wider than its box", () => {
    expect(isTextTruncated({ scrollWidth: 240, clientWidth: 120 })).toBe(true);
  });

  it("is false when the text fits its box", () => {
    expect(isTextTruncated({ scrollWidth: 120, clientWidth: 120 })).toBe(false);
  });

  it("is false without an element", () => {
    expect(isTextTruncated(null)).toBe(false);
  });
});
