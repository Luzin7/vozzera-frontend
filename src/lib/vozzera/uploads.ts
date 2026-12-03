import { api, API_BASE } from "@/lib/vozzera/api";
import type { ChatAttachment } from "@/lib/vozzera/types";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_PIXELS = 12_000_000;
const MAX_EDGE = 2560;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export class ImageUploadError extends Error {}

export function validateImageFile(file: Pick<File, "type" | "size">): string | null {
  if (!IMAGE_TYPES.has(file.type)) return "Selecione uma imagem PNG, JPEG ou WebP.";
  if (file.size > MAX_FILE_BYTES) return "A imagem deve ter no máximo 25 MB.";
  return null;
}

export async function prepareImage(file: File): Promise<Blob> {
  const problem = validateImageFile(file);
  if (problem) throw new ImageUploadError(problem);
  const dimensions = imageDimensions(new Uint8Array(await file.arrayBuffer()), file.type);
  if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0)
    throw new ImageUploadError("Não foi possível ler a imagem.");
  if (dimensions.width * dimensions.height > MAX_PIXELS)
    throw new ImageUploadError("A imagem deve ter no máximo 12 megapixels.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > MAX_PIXELS)
      throw new ImageUploadError("A imagem deve ter no máximo 12 megapixels.");
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new ImageUploadError("Não foi possível preparar a imagem.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = file.type === "image/png" ? "image/png" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
    if (!blob || blob.size > MAX_UPLOAD_BYTES)
      throw new ImageUploadError("A imagem preparada deve ter no máximo 8 MB.");
    if (!IMAGE_TYPES.has(blob.type))
      throw new ImageUploadError("Não foi possível preparar a imagem neste navegador.");
    return blob;
  } finally {
    bitmap.close();
  }
}

export function uploadImage(
  blob: Blob,
  onProgress: (percent: number) => void,
  signal: AbortSignal,
): Promise<ChatAttachment> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open("POST", `${API_BASE}/api/uploads`);
    xhr.withCredentials = true;
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded * 100) / event.total));
    };
    xhr.onload = () => {
      signal.removeEventListener("abort", abort);
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ImageUploadError("Não foi possível enviar a imagem. Tente novamente."));
        return;
      }
      try {
        resolve(JSON.parse(xhr.responseText) as ChatAttachment);
      } catch {
        reject(new ImageUploadError("Resposta inválida ao enviar imagem."));
      }
    };
    xhr.onerror =
      xhr.ontimeout =
      xhr.onabort =
        () => {
          signal.removeEventListener("abort", abort);
          reject(new ImageUploadError("Envio interrompido. Tente novamente."));
        };
    if (signal.aborted) {
      reject(new ImageUploadError("Envio interrompido."));
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    const form = new FormData();
    form.append("file", blob, "imagem");
    xhr.send(form);
  });
}

export function removeUploadedImage(id: string): Promise<void> {
  return api<void>(`/api/uploads/${id}`, { method: "DELETE", signal: AbortSignal.timeout(10_000) });
}

type Dimensions = { width: number; height: number };

function pngDimensions(data: Uint8Array): Dimensions | null {
  if (
    data.length < 24 ||
    data[0] !== 137 ||
    data[1] !== 80 ||
    data[2] !== 78 ||
    data[3] !== 71 ||
    String.fromCodePoint(...data.slice(12, 16)) !== "IHDR"
  )
    return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function isJpegSizeMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function jpegMarker(data: Uint8Array, start: number): { marker: number; offset: number } | null {
  if (data[start] !== 255) return null;
  let offset = start;
  while (data[offset] === 255) offset++;
  const marker = data[offset];
  if (marker === undefined || marker === 0xda || marker === 0xd9) return null;
  return { marker, offset: offset + 1 };
}

function isJpegStandaloneMarker(marker: number): boolean {
  return marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
}

function jpegDimensions(data: Uint8Array): Dimensions | null {
  if (data.length < 4 || data[0] !== 255 || data[1] !== 216) return null;
  let offset = 2;
  while (offset + 8 < data.length) {
    const entry = jpegMarker(data, offset);
    if (!entry) return null;
    const { marker } = entry;
    offset = entry.offset;
    if (isJpegStandaloneMarker(marker)) continue;
    if (offset + 2 > data.length) return null;
    const length = (data[offset]! << 8) | data[offset + 1]!;
    if (length < 2 || offset + length > data.length) return null;
    if (isJpegSizeMarker(marker)) {
      if (length < 7) return null;
      return {
        height: (data[offset + 3]! << 8) | data[offset + 4]!,
        width: (data[offset + 5]! << 8) | data[offset + 6]!,
      };
    }
    offset += length;
  }
  return null;
}

function webpDimensions(data: Uint8Array): Dimensions | null {
  if (
    data.length < 30 ||
    String.fromCodePoint(...data.slice(0, 4)) !== "RIFF" ||
    String.fromCodePoint(...data.slice(8, 12)) !== "WEBP"
  )
    return null;
  const type = String.fromCodePoint(...data.slice(12, 16));
  if (type === "VP8X")
    return {
      width: 1 + data[24]! + (data[25]! << 8) + (data[26]! << 16),
      height: 1 + data[27]! + (data[28]! << 8) + (data[29]! << 16),
    };
  if (type === "VP8L" && data[20] === 0x2f) {
    const bits = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(21, true);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  if (type === "VP8 " && data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  return null;
}

export function imageDimensions(data: Uint8Array, type: string): Dimensions | null {
  if (type === "image/png") return pngDimensions(data);
  if (type === "image/jpeg") return jpegDimensions(data);
  if (type === "image/webp") return webpDimensions(data);
  return null;
}
