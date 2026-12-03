import { useState } from "react";

import { api } from "@/lib/vozzera/api";
import type { ChatAttachment } from "@/lib/vozzera/types";

type RenewedImage = { url: string; url_expires_at: string };

export function useAttachmentImage(attachment: ChatAttachment) {
  const [url, setUrl] = useState(attachment.url);
  const [version, setVersion] = useState(0);
  const [renewalStarted, setRenewalStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const renew = async () => {
    setRenewalStarted(true);
    try {
      const renewed = await api<RenewedImage>(`/api/attachments/${attachment.id}/url`, {
        signal: AbortSignal.timeout(10_000),
      });
      setUrl(renewed.url);
      setVersion((current) => current + 1);
    } catch {
      setFailed(true);
    }
  };

  const handleError = () => {
    if (renewalStarted) {
      setFailed(true);
      return;
    }
    void renew();
  };

  const handleLoad = () => setLoaded(true);

  return { url, version, failed, loaded, handleError, handleLoad };
}
