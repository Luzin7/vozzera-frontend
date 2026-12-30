import { isCancelledError } from "@tanstack/react-query";

import { isUnauthorized, probeCurrentUser } from "@/lib/vozzera/api";

function isAbortError(error: unknown): boolean {
  const isErrorLike =
    error instanceof Error ||
    (typeof DOMException !== "undefined" && error instanceof DOMException);
  return isErrorLike && error.name === "AbortError";
}

export function isRequestCancelled(error: unknown): boolean {
  return isCancelledError(error) || isAbortError(error);
}

export function isSessionRejected(error: unknown): boolean {
  return isUnauthorized(error);
}

export async function checkSessionAlive(): Promise<boolean> {
  try {
    await probeCurrentUser();
    return true;
  } catch (err) {
    return !isSessionRejected(err);
  }
}
