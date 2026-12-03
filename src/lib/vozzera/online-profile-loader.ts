import type { UserProfile } from "@/lib/vozzera/profile";

export type OnlineProfileLoaderDeps = {
  fetchProfile: (userId: string, signal: AbortSignal) => Promise<UserProfile>;
  isKnown: (userId: string) => boolean;
  apply: (profile: UserProfile) => void;
  timeoutMs: number;
};

export type OnlineProfileLoader = {
  load: (userId: string) => void;
  cancel: () => void;
};

type ProfileRequest = {
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
};

function abortRequest(request: ProfileRequest) {
  clearTimeout(request.timer);
  request.controller.abort();
}

export function createOnlineProfileLoader(deps: OnlineProfileLoaderDeps): OnlineProfileLoader {
  const inFlight = new Map<string, ProfileRequest>();

  const release = (userId: string, controller: AbortController) => {
    const request = inFlight.get(userId);
    if (!request || request.controller !== controller) return;

    clearTimeout(request.timer);
    inFlight.delete(userId);
  };

  const load = (userId: string) => {
    if (deps.isKnown(userId) || inFlight.has(userId)) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      release(userId, controller);
    }, deps.timeoutMs);
    inFlight.set(userId, { controller, timer });

    void deps
      .fetchProfile(userId, controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        deps.apply(profile);
      })
      .catch(() => undefined)
      .finally(() => release(userId, controller));
  };

  const cancel = () => {
    inFlight.forEach(abortRequest);
    inFlight.clear();
  };

  return { load, cancel };
}
