import { describe, expect, it } from "vitest";
import { imageDimensions, validateImageFile } from "@/lib/vozzera/uploads";

describe("validateImageFile", () => {
  it("accepts supported images within the limit", () => {
    expect(validateImageFile({ type: "image/png", size: 100 })).toBeNull();
  });
  it("rejects unsupported and large files", () => {
    expect(validateImageFile({ type: "image/svg+xml", size: 100 })).toBe(
      "Selecione uma imagem PNG, JPEG ou WebP.",
    );
    expect(validateImageFile({ type: "image/jpeg", size: 25 * 1024 * 1024 + 1 })).toBe(
      "A imagem deve ter no máximo 25 MB.",
    );
  });
});

describe("imageDimensions", () => {
  it("reads dimensions from PNG headers", () => {
    const header = new Uint8Array(24);
    header.set([137, 80, 78, 71, 13, 10, 26, 10]);
    header.set([73, 72, 68, 82], 12);
    new DataView(header.buffer).setUint32(16, 4000);
    new DataView(header.buffer).setUint32(20, 3000);
    expect(imageDimensions(header, "image/png")).toEqual({ width: 4000, height: 3000 });
  });
  it("rejects truncated headers", () => {
    expect(imageDimensions(new Uint8Array([1, 2]), "image/png")).toBeNull();
  });
});

it("reads JPEG and WebP dimensions before decoding", () => {
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 11, 8, 0, 2, 0, 3, 1, 1, 17, 0, 255, 217]);
  expect(imageDimensions(jpeg, "image/jpeg")).toEqual({ width: 3, height: 2 });
  const webp = new Uint8Array(30);
  webp.set(new TextEncoder().encode("RIFF"), 0);
  webp.set(new TextEncoder().encode("WEBPVP8X"), 8);
  webp[24] = 2;
  webp[27] = 1;
  expect(imageDimensions(webp, "image/webp")).toEqual({ width: 3, height: 2 });
});
