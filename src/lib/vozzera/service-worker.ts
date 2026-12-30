export const SW_READY_TIMEOUT_MS = 3000;

async function lookupActiveRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator.serviceWorker.getRegistration === "function") {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
  }
  return navigator.serviceWorker.ready;
}

export async function resolveServiceWorkerRegistration(
  timeoutMs = SW_READY_TIMEOUT_MS,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;

  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });

  try {
    return await Promise.race([lookupActiveRegistration(), timeout]);
  } catch {
    return null;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
