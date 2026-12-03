import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/vozzera/api";
import {
  AvatarTooLargeError,
  AvatarTooManyPixelsError,
  AvatarTypeError,
  AvatarUnreadableError,
  avatarErrorMessage,
  avatarFileError,
  prepareAvatar,
} from "@/lib/vozzera/avatar-upload";

const pngHeader = (width: number, height: number): Uint8Array<ArrayBuffer> => {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
};

const megabytes = (count: number) => count * 1024 * 1024;

describe("avatarFileError", () => {
  it("accepts PNG, JPEG and WebP up to 25 MB", () => {
    expect(avatarFileError({ type: "image/png", size: megabytes(25) })).toBeNull();
    expect(avatarFileError({ type: "image/jpeg", size: 1 })).toBeNull();
    expect(avatarFileError({ type: "image/webp", size: 1 })).toBeNull();
  });

  it("rejects another file type", () => {
    const error = avatarFileError({ type: "image/gif", size: 1 });
    expect(error).toBeInstanceOf(AvatarTypeError);
    expect(error?.message).toBe("Use uma foto em PNG, JPEG ou WebP.");
  });

  it("rejects a file above 25 MB", () => {
    const error = avatarFileError({ type: "image/png", size: megabytes(25) + 1 });
    expect(error).toBeInstanceOf(AvatarTooLargeError);
    expect(error?.message).toBe("A foto passa de 25 MB. Escolha um arquivo menor.");
  });
});

describe("avatarErrorMessage", () => {
  it("keeps the message of an avatar error", () => {
    expect(avatarErrorMessage(new AvatarTooManyPixelsError())).toBe(
      "A foto passa de 12 megapixels. Escolha uma imagem menor.",
    );
  });

  it("falls back to the retry message for a network error", () => {
    expect(avatarErrorMessage(new ApiError(500, "Não foi possível alterar a foto."))).toBe(
      "Não foi possível alterar a foto. Tente de novo.",
    );
  });

  it("falls back to the retry message for an unknown cause", () => {
    expect(avatarErrorMessage("boom")).toBe("Não foi possível alterar a foto. Tente de novo.");
  });
});

describe("prepareAvatar", () => {
  it("rejects an image above 12 megapixels", async () => {
    const file = new File([pngHeader(4001, 3000)], "wide.png", { type: "image/png" });
    await expect(prepareAvatar(file)).rejects.toBeInstanceOf(AvatarTooManyPixelsError);
  });

  it("rejects an image it cannot read", async () => {
    const file = new File([new Uint8Array(24)], "broken.png", { type: "image/png" });
    await expect(prepareAvatar(file)).rejects.toBeInstanceOf(AvatarUnreadableError);
  });

  it("rejects a file type before reading it", async () => {
    const file = new File([pngHeader(10, 10)], "animado.gif", { type: "image/gif" });
    await expect(prepareAvatar(file)).rejects.toBeInstanceOf(AvatarTypeError);
  });
});
