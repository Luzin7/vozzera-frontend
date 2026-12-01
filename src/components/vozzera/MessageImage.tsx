import { useState } from "react";

import { api } from "@/lib/vozzera/api";
import type { ChatAttachment } from "@/lib/vozzera/types";

type RenewedImage = { url: string; url_expires_at: string };

export function MessageImage({ attachment }: Readonly<{ attachment: ChatAttachment }>) {
  const [url, setUrl] = useState(attachment.url);
  const [imageVersion, setImageVersion] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const renew = async () => {
    if (loading) return;
    setLoading(true);
    setAttempted(true);
    try {
      const result = await api<RenewedImage>(`/api/attachments/${attachment.id}/url`, {
        signal: AbortSignal.timeout(10_000),
      });
      setUrl(result.url);
      setImageVersion((version) => version + 1);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (failed)
    return (
      <button
        type="button"
        className="rounded-md border border-border bg-muted px-4 py-3 text-sm"
        onClick={() => void renew()}
      >
        Imagem indisponível · Tentar de novo
      </button>
    );
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block max-w-full">
      <img
        key={imageVersion}
        src={url}
        alt="Imagem anexada, abrir em tamanho original"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="max-h-64 max-w-full rounded-md object-contain"
        onError={() => {
          if (attempted) {
            setFailed(true);
            return;
          }
          void renew();
        }}
      />
    </a>
  );
}
