import { describe, expect, it } from "vitest";

import { imgSrcSources } from "@/lib/vozzera/csp";

describe("imgSrcSources", () => {
  it("allows blob images so the avatar preview renders", () => {
    expect(imgSrcSources("https://api.exemplo.test", false)).toBe("'self' data: blob: https:");
  });

  it("allows the API origin in development so local avatars load", () => {
    expect(imgSrcSources("http://localhost:8080", true)).toBe(
      "'self' data: blob: https: http://localhost:8080",
    );
  });

  it("adds nothing in development when the API shares the origin", () => {
    expect(imgSrcSources("", true)).toBe("'self' data: blob: https:");
  });
});
