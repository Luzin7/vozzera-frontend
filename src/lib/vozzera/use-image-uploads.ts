import { useCallback, useEffect, useRef, useState } from "react";
import {
  prepareImage,
  uploadImage,
  removeUploadedImage,
  ImageUploadError,
} from "@/lib/vozzera/uploads";
import type { ChatAttachment } from "@/lib/vozzera/types";

export function useImageUploads() {
  const activeRef = useRef(true);
  const controllersRef = useRef(new Map<string, AbortController>());
  const [uploads, setUploads] = useState<
    Array<{
      key: string;
      name: string;
      progress: number;
      attachment?: ChatAttachment;
      error?: string;
    }>
  >([]);
  useEffect(() => {
    const controllers = controllersRef.current;
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    };
  }, []);
  const updateProgress = (key: string, progress: number) => {
    setUploads((prev) => prev.map((item) => (item.key === key ? { ...item, progress } : item)));
  };
  const addImages = async (files: File[]) => {
    const available = Math.max(0, 10 - uploads.length);
    const queue = files.slice(0, available).map((file) => {
      const key = crypto.randomUUID();
      const controller = new AbortController();
      controllersRef.current.set(key, controller);
      return { file, key, controller };
    });
    setUploads((prev) => [
      ...prev,
      ...queue.map(({ file, key }) => ({ key, name: file.name || "Imagem colada", progress: 0 })),
    ]);
    const process = async ({ file, key, controller }: (typeof queue)[number]) => {
      if (!activeRef.current || controller.signal.aborted) return;
      try {
        const blob = await prepareImage(file);
        if (controller.signal.aborted || !activeRef.current) return;
        const attachment = await uploadImage(
          blob,
          (progress) => updateProgress(key, progress),
          controller.signal,
        );
        setUploads((prev) =>
          prev.map((item) => (item.key === key ? { ...item, attachment } : item)),
        );
      } catch (error) {
        if (!controller.signal.aborted)
          setUploads((prev) =>
            prev.map((item) =>
              item.key === key
                ? {
                    ...item,
                    error:
                      error instanceof ImageUploadError
                        ? error.message
                        : "Não foi possível preparar a imagem.",
                  }
                : item,
            ),
          );
      } finally {
        controllersRef.current.delete(key);
      }
    };
    await queue.reduce((previous, item) => previous.then(() => process(item)), Promise.resolve());
  };
  const removeImage = (key: string) => {
    const attachment = uploads.find((item) => item.key === key)?.attachment;
    if (attachment) void removeUploadedImage(attachment.id).catch(() => undefined);
    controllersRef.current.get(key)?.abort();
    controllersRef.current.delete(key);
    setUploads((prev) => prev.filter((item) => item.key !== key));
  };
  const clearImages = useCallback(() => setUploads([]), []);
  return { uploads, addImages, removeImage, clearImages };
}
