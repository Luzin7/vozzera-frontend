import { squareCrop } from "@/lib/vozzera/profile";
import { ImageUploadError, imageDimensions } from "@/lib/vozzera/uploads";

export const AVATAR_LIMITS = {
  fileBytes: 25 * 1024 * 1024,
  pixels: 12_000_000,
  edge: 256,
  preparedBytes: 2 * 1024 * 1024,
} as const;

const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export const AVATAR_ERROR_FALLBACK = "Não foi possível alterar a foto. Tente de novo.";

export class AvatarError extends ImageUploadError {}

export class AvatarTypeError extends AvatarError {
  constructor() {
    super("Use uma foto em PNG, JPEG ou WebP.");
  }
}

export class AvatarTooLargeError extends AvatarError {
  constructor() {
    super("A foto passa de 25 MB. Escolha um arquivo menor.");
  }
}

export class AvatarTooManyPixelsError extends AvatarError {
  constructor() {
    super("A foto passa de 12 megapixels. Escolha uma imagem menor.");
  }
}

export class AvatarUnreadableError extends AvatarError {
  constructor() {
    super("Não foi possível ler a foto. Escolha outro arquivo.");
  }
}

export class AvatarPrepareError extends AvatarError {
  constructor() {
    super(AVATAR_ERROR_FALLBACK);
  }
}

export function avatarFileError(file: Pick<File, "type" | "size">): AvatarError | null {
  if (!AVATAR_TYPES.has(file.type)) return new AvatarTypeError();
  if (file.size > AVATAR_LIMITS.fileBytes) return new AvatarTooLargeError();
  return null;
}

export function avatarErrorMessage(cause: unknown): string {
  if (cause instanceof AvatarError) return cause.message;
  return AVATAR_ERROR_FALLBACK;
}

export async function prepareAvatar(file: File): Promise<Blob> {
  const invalid = avatarFileError(file);
  if (invalid) throw invalid;
  const dimensions = imageDimensions(new Uint8Array(await file.arrayBuffer()), file.type);
  if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0)
    throw new AvatarUnreadableError();
  if (dimensions.width * dimensions.height > AVATAR_LIMITS.pixels)
    throw new AvatarTooManyPixelsError();
  const bitmap = await createImageBitmap(file);
  try {
    const crop = squareCrop(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_LIMITS.edge;
    canvas.height = AVATAR_LIMITS.edge;
    const context = canvas.getContext("2d");
    if (!context) throw new AvatarPrepareError();
    context.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.size,
      crop.size,
      0,
      0,
      AVATAR_LIMITS.edge,
      AVATAR_LIMITS.edge,
    );
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob || blob.size > AVATAR_LIMITS.preparedBytes) throw new AvatarPrepareError();
    return blob;
  } finally {
    bitmap.close();
  }
}
